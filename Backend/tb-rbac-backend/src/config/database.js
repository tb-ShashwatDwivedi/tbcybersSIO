const logger = require('../utils/logger');
const { getPrimaryDatabase, getSecondaryDatabase, updatePrimaryAndSecondary } = require('./ha_config');

// Load environment variables directly from .env
require('dotenv').config();

class Database {
  constructor() {
    this.primaryPool = null;
    this.secondaryPool = null;
    this.isConnected = false;
  }

  async initialize() {
    try {
      await updatePrimaryAndSecondary();
      this.primaryPool = await getPrimaryDatabase();
      this.secondaryPool = await getSecondaryDatabase();

      // Test primary connection
      const client = await this.primaryPool.connect();
      await client.query('SELECT NOW()');
      client.release();

      this.isConnected = true;
      logger.info('HA PostgreSQL pools established successfully');
      
      // Initialize database schema
      await this.initializeSchema();
      
      return this.primaryPool;
    } catch (error) {
      logger.error('Failed to initialize database:', error);
      throw error;
    }
  }

  async initializeSchema() {
    try {
      // Always run schema changes on primary
      const client = await this.primaryPool.connect();
      
      // Create Casbin policy table for RBAC
      await client.query(`
        CREATE TABLE IF NOT EXISTS casbin_rule (
          id SERIAL PRIMARY KEY,
          ptype VARCHAR(255) NOT NULL,
          v0 VARCHAR(255),
          v1 VARCHAR(255),
          v2 VARCHAR(255),
          v3 VARCHAR(255),
          v4 VARCHAR(255),
          v5 VARCHAR(255),
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // Create indexes for better performance
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_casbin_rule_ptype ON casbin_rule(ptype);
      `);
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_casbin_rule_v0 ON casbin_rule(v0);
      `);
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_casbin_rule_v1 ON casbin_rule(v1);
      `);
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_casbin_rule_ptype_v0 ON casbin_rule(ptype, v0);
      `);

      // Create separate table for ABAC rules
      await client.query(`
        CREATE TABLE IF NOT EXISTS casbin_abac_rule (
          id SERIAL PRIMARY KEY,
          ptype VARCHAR(255) NOT NULL,
          v0 VARCHAR(255),
          v1 VARCHAR(255),
          v2 VARCHAR(255),
          v3 VARCHAR(255),
          v4 VARCHAR(255),
          v5 VARCHAR(255),
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // Create indexes for ABAC table
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_casbin_abac_rule_ptype ON casbin_abac_rule(ptype);
      `);
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_casbin_abac_rule_v0 ON casbin_abac_rule(v0);
      `);

      // Create roles table for extended role management
      await client.query(`
        CREATE TABLE IF NOT EXISTS roles (
          id SERIAL PRIMARY KEY,
          role_name VARCHAR(255) UNIQUE NOT NULL,
          product JSONB,
          status VARCHAR(50) DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
          description TEXT,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // Create indexes for roles table
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_roles_role_name ON roles(role_name);
      `);
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_roles_product ON roles USING GIN (product);
      `);
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_roles_status ON roles(status);
      `);

      // Create audit log table for tracking permission changes
      await client.query(`
        CREATE TABLE IF NOT EXISTS rbac_audit_log (
          id SERIAL PRIMARY KEY,
          action VARCHAR(100) NOT NULL,
          subject VARCHAR(255),
          object VARCHAR(255),
          details JSONB,
          performed_by VARCHAR(255),
          performed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          ip_address INET,
          user_agent TEXT
        )
      `);

      // Create index on audit log
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_rbac_audit_log_performed_at ON rbac_audit_log(performed_at);
      `);
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_rbac_audit_log_subject ON rbac_audit_log(subject);
      `);

      client.release();
      logger.info('Database schema initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize database schema:', error);
      throw error;
    }
  }

  async testConnection() {
    try {
      if (!this.primaryPool) {
        return false;
      }
      
      const client = await this.primaryPool.connect();
      const result = await client.query('SELECT 1 as connected');
      client.release();
      
      return result.rows.length > 0;
    } catch (error) {
      logger.error('Database connection test failed:', error);
      return false;
    }
  }

  async query(text, params = [], options = {}) {
    const start = Date.now();
    const { isWrite = false } = options;

    let pool;
    let client;

    try {
      pool = isWrite ? await getPrimaryDatabase() : await getSecondaryDatabase();

      if (!pool) {
        throw new Error('Database pool is not available');
      }

      if (Array.isArray(params) && params.length > 100) {
        client = await pool.connect();
        const res = await client.query(text, params);
        client.release();
        const duration = Date.now() - start;
        if (duration > 1000) {
          logger.warn(`Slow query detected: ${duration}ms`, {
            query: text.substring(0, 100) + '...',
            operation: isWrite ? 'write' : 'read'
          });
        }
        return res;
      }

      const res = await pool.query(text, params);
      const duration = Date.now() - start;
      if (duration > 1000) {
        logger.warn(`Slow query detected: ${duration}ms`, {
          query: text.substring(0, 100) + '...',
          operation: isWrite ? 'write' : 'read'
        });
      }
      return res;

    } catch (error) {
      if (client) {
        client.release();
      }

      logger.error('Query error', {
        text: text.substring(0, 200) + '...',
        error: error.message,
        operation: isWrite ? 'write' : 'read',
        paramCount: Array.isArray(params) ? params.length : 0
      });

      if (
        error.message.includes('too many clients') ||
        error.message.includes('connection') ||
        error.code === 'ECONNRESET'
      ) {
        logger.info('Attempting to refresh database connections due to connection error');
        await updatePrimaryAndSecondary();

        try {
          pool = isWrite ? await getPrimaryDatabase() : await getSecondaryDatabase();
          if (!pool) {
            throw new Error('Database pool is still not available after refresh');
          }

          const res = await pool.query(text, params);
          logger.info('Query succeeded after connection refresh');
          return res;
        } catch (retryError) {
          logger.error('Query failed after connection refresh', {
            error: retryError.message,
            query: text.substring(0, 100) + '...'
          });
          throw retryError;
        }
      } else {
        throw error;
      }
    }
  }

  async getClient(readOnly = false) {
    const pool = readOnly && this.secondaryPool ? this.secondaryPool : this.primaryPool;
    return await pool.connect();
  }

  async logAction(action, subject, object, details = {}, performedBy = null, ipAddress = null, userAgent = null) {
    try {
      await this.query(`
        INSERT INTO rbac_audit_log (action, subject, object, details, performed_by, ip_address, user_agent)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
      `, [action, subject, object, JSON.stringify(details), performedBy, ipAddress, userAgent], { isWrite: true });
    } catch (error) {
      logger.error('Failed to log audit action:', error);
      // Don't throw error for audit logging failures
    }
  }

  async getAuditLogs(limit = 100, offset = 0, filters = {}) {
    try {
      let query = 'SELECT * FROM rbac_audit_log';
      let params = [];
      let whereConditions = [];
      let paramIndex = 1;

      if (filters.subject) {
        whereConditions.push(`subject = $${paramIndex++}`);
        params.push(filters.subject);
      }

      if (filters.action) {
        whereConditions.push(`action = $${paramIndex++}`);
        params.push(filters.action);
      }

      if (filters.dateFrom) {
        whereConditions.push(`performed_at >= $${paramIndex++}`);
        params.push(filters.dateFrom);
      }

      if (filters.dateTo) {
        whereConditions.push(`performed_at <= $${paramIndex++}`);
        params.push(filters.dateTo);
      }

      if (whereConditions.length > 0) {
        query += ' WHERE ' + whereConditions.join(' AND ');
      }

      query += ` ORDER BY performed_at DESC LIMIT $${paramIndex++} OFFSET $${paramIndex++}`;
      params.push(limit, offset);

      const result = await this.query(query, params);
      return result.rows;
    } catch (error) {
      logger.error('Failed to get audit logs:', error);
      return [];
    }
  }

  async close() {
    try {
      const pools = [this.primaryPool, this.secondaryPool].filter(Boolean);
      for (const pool of pools) {
        try {
          await pool.end();
        } catch (e) {
          logger.error('Error closing pool:', e);
        }
      }
      this.primaryPool = null;
      this.secondaryPool = null;
      this.isConnected = false;
      logger.info('Database connection pools closed');
    } catch (error) {
      logger.error('Error closing database connection:', error);
    }
  }

  // Role management methods
  async createRole(roleName, product = null, status = 'active', description = null) {
    try {
      // Convert product to array if it's a string
      let productArray = product;
      if (typeof product === 'string') {
        productArray = [product];
      } else if (Array.isArray(product)) {
        productArray = product;
      } else if (product === null || product === undefined) {
        productArray = null;
      }

      const result = await this.query(`
        INSERT INTO roles (role_name, product, status, description)
        VALUES ($1, $2, $3, $4)
        RETURNING *
      `, [roleName, productArray ? JSON.stringify(productArray) : null, status, description], { isWrite: true });
      
      // Product field is already parsed by PostgreSQL JSONB type
      // No need to parse it again
      
      return result.rows[0];
    } catch (error) {
      logger.error('Failed to create role:', error);
      throw error;
    }
  }

  async getRole(roleName) {
    try {
      const result = await this.query(`
        SELECT * FROM roles WHERE role_name = $1
      `, [roleName]);
      
      // Product field is already parsed by PostgreSQL JSONB type
      // No need to parse it again
      
      return result.rows[0] || null;
    } catch (error) {
      logger.error('Failed to get role:', error);
      throw error;
    }
  }

  async getAllRoles(filters = {}) {
    try {
      let query = 'SELECT * FROM roles';
      let params = [];
      let whereConditions = [];
      let paramIndex = 1;

      // Exclude reserved super admin role from general listings.
      whereConditions.push(`role_name != $${paramIndex++}`);
      params.push('super_admin');

      if (filters.product) {
        // Handle both string and array product filters
        let productFilter = filters.product;
        if (typeof productFilter === 'string') {
          productFilter = [productFilter];
        }
        
        if (Array.isArray(productFilter) && productFilter.length > 0) {
          // Use JSONB contains operator to check if any of the filter products exist in the role's product array
          whereConditions.push(`product ?| $${paramIndex++}`);
          params.push(productFilter);
        }
      }

      if (filters.status) {
        whereConditions.push(`status = $${paramIndex++}`);
        params.push(filters.status);
      }

      if (whereConditions.length > 0) {
        query += ' WHERE ' + whereConditions.join(' AND ');
      }
      
      query += ' ORDER BY role_name';

      const result = await this.query(query, params);
      
      // Product fields are already parsed by PostgreSQL JSONB type
      // No need to parse them again
      
      return result.rows;
    } catch (error) {
      logger.error('Failed to get all roles:', error);
      throw error;
    }
  }

  async updateRole(roleName, updates) {
    try {
      const allowedFields = ['product', 'status', 'description'];
      const setClause = [];
      const params = [];
      let paramIndex = 1;

      for (const [key, value] of Object.entries(updates)) {
        if (allowedFields.includes(key)) {
          if (key === 'product') {
            // Convert product to array if it's a string
            let productArray = value;
            if (typeof value === 'string') {
              productArray = [value];
            } else if (Array.isArray(value)) {
              productArray = value;
            } else if (value === null || value === undefined) {
              productArray = null;
            }
            setClause.push(`${key} = $${paramIndex++}`);
            params.push(productArray ? JSON.stringify(productArray) : null);
          } else {
            setClause.push(`${key} = $${paramIndex++}`);
            params.push(value);
          }
        }
      }

      if (setClause.length === 0) {
        throw new Error('No valid fields to update');
      }

      setClause.push(`updated_at = CURRENT_TIMESTAMP`);
      params.push(roleName);

      const result = await this.query(`
        UPDATE roles 
        SET ${setClause.join(', ')}
        WHERE role_name = $${paramIndex}
        RETURNING *
      `, params, { isWrite: true });

      // Product field is already parsed by PostgreSQL JSONB type
      // No need to parse it again

      return result.rows[0] || null;
    } catch (error) {
      logger.error('Failed to update role:', error);
      throw error;
    }
  }

  async deleteRole(roleName) {
    try {
      const result = await this.query(`
        DELETE FROM roles WHERE role_name = $1 RETURNING *
      `, [roleName], { isWrite: true });
      return result.rows[0] || null;
    } catch (error) {
      logger.error('Failed to delete role:', error);
      throw error;
    }
  }

  getConnectionInfo() {
    return {
      host: this.primaryPool?.options?.host || process.env.DB_HOST || 'localhost',
      port: parseInt(process.env.DB_PORT, 10) || 5432,
      database: process.env.DB_NAME || 'rbac_service',
      user: process.env.DB_USER || 'postgres',
      connected: this.isConnected,
      totalConnections: this.primaryPool ? this.primaryPool.totalCount : 0,
      idleConnections: this.primaryPool ? this.primaryPool.idleCount : 0,
      waitingConnections: this.primaryPool ? this.primaryPool.waitingCount : 0,
      secondaryHost: this.secondaryPool?.options?.host || null,
      secondaryTotalConnections: this.secondaryPool ? this.secondaryPool.totalCount : 0,
      secondaryIdleConnections: this.secondaryPool ? this.secondaryPool.idleCount : 0,
      secondaryWaitingConnections: this.secondaryPool ? this.secondaryPool.waitingCount : 0
    };
  }
}

// Create singleton instance
const database = new Database();

module.exports = database;