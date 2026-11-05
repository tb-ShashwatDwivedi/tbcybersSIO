/******/ (() => { // webpackBootstrap
/******/ 	"use strict";
/******/ 	var __webpack_modules__ = ({

/***/ 200
(module, __unused_webpack_exports, __webpack_require__) {



const {
  Helper
} = __webpack_require__(166);
const logger = __webpack_require__(893);
const DB_WRITE = {
  isWrite: true
};
class PgAdapter {
  constructor(database, tableName = 'casbin_rule') {
    this.database = database;
    this.tableName = tableName;
    this.filtered = false;
  }
  static async newAdapter(database, tableName = 'casbin_rule') {
    const adapter = new PgAdapter(database, tableName);
    return adapter;
  }
  async loadPolicy(model) {
    try {
      // Reset filtered state when loading all policies
      this.filtered = false;
      const query = `SELECT ptype, v0, v1, v2, v3, v4, v5 FROM ${this.tableName}`;
      const result = await this.database.query(query);
      for (const row of result.rows) {
        const line = this.filterRow(row);
        if (line) {
          Helper.loadPolicyLine(line, model);
        }
      }
      logger.debug(`Loaded ${result.rows.length} policy rules from ${this.tableName}`);
    } catch (error) {
      logger.error('Error loading policy:', error);
      throw error;
    }
  }
  async savePolicy(model) {
    try {
      // Clear existing policies
      await this.database.query(`DELETE FROM ${this.tableName}`, [], DB_WRITE);
      const policies = [];

      // Process policy rules
      if (model.model.has('p')) {
        for (const [key, ast] of model.model.get('p')) {
          for (const rule of ast.policy) {
            policies.push(['p', key, ...rule]);
          }
        }
      }

      // Process role inheritance rules
      if (model.model.has('g')) {
        for (const [key, ast] of model.model.get('g')) {
          for (const rule of ast.policy) {
            policies.push(['g', key, ...rule]);
          }
        }
      }

      // Insert policies in batch
      if (policies.length > 0) {
        const values = policies.map((policy, index) => {
          const params = [];
          for (let i = 0; i < 7; i++) {
            // ptype + 6 values (v0-v5)
            params.push(`$${index * 7 + i + 1}`);
          }
          return `(${params.join(', ')})`;
        }).join(', ');
        const insertQuery = `
          INSERT INTO ${this.tableName} (ptype, v0, v1, v2, v3, v4, v5) 
          VALUES ${values}
        `;
        const params = [];
        for (const policy of policies) {
          // Add ptype
          params.push(policy[0]);

          // Add values (v0-v5), pad with null if needed
          for (let i = 1; i < 7; i++) {
            params.push(policy[i] || null);
          }
        }
        await this.database.query(insertQuery, params, DB_WRITE);
        logger.debug(`Saved ${policies.length} policy rules to ${this.tableName}`);
      }

      // Reset filtered state after successful save
      this.filtered = false;
    } catch (error) {
      logger.error('Error saving policy:', error);
      throw error;
    }
  }
  async addPolicy(sec, ptype, rule) {
    try {
      // For role inheritance policies (g), check if it already exists
      if (ptype === 'g' && rule.length >= 2) {
        const existingQuery = `
          SELECT COUNT(*) as count FROM ${this.tableName} 
          WHERE ptype = $1 AND v0 = $2 AND v1 = $3
        `;
        const existingResult = await this.database.query(existingQuery, [ptype, rule[0], rule[1]]);
        if (parseInt(existingResult.rows[0].count) > 0) {
          logger.debug(`Policy already exists: ${ptype} ${rule.join(' ')}`);
          return true; // Policy already exists, consider it successful
        }
      }
      const query = `
        INSERT INTO ${this.tableName} (ptype, v0, v1, v2, v3, v4, v5) 
        VALUES ($1, $2, $3, $4, $5, $6, $7)
      `;
      const params = [ptype];
      for (let i = 0; i < 6; i++) {
        params.push(rule[i] || null);
      }
      await this.database.query(query, params, DB_WRITE);

      // Log the action
      await this.database.logAction('ADD_POLICY', rule[0], rule[1], {
        ptype,
        rule,
        table: this.tableName
      });
      logger.debug(`Added policy: ${ptype} ${rule.join(' ')}`);
      return true;
    } catch (error) {
      logger.error('Error adding policy:', error);
      throw error;
    }
  }
  async removePolicy(sec, ptype, rule) {
    try {
      let query = `DELETE FROM ${this.tableName} WHERE ptype = $1`;
      const params = [ptype];
      let paramIndex = 2;
      for (let i = 0; i < rule.length; i++) {
        if (rule[i] !== undefined && rule[i] !== null) {
          query += ` AND v${i} = $${paramIndex++}`;
          params.push(rule[i]);
        } else {
          query += ` AND v${i} IS NULL`;
        }
      }
      const result = await this.database.query(query, params, DB_WRITE);
      if (result.rowCount > 0) {
        // Log the action
        await this.database.logAction('REMOVE_POLICY', rule[0], rule[1], {
          ptype,
          rule,
          table: this.tableName,
          removed: result.rowCount
        });
        logger.debug(`Removed ${result.rowCount} policy rule(s): ${ptype} ${rule.join(' ')}`);
      }
      return result.rowCount > 0;
    } catch (error) {
      logger.error('Error removing policy:', error);
      throw error;
    }
  }
  async removeFilteredPolicy(sec, ptype, fieldIndex, ...fieldValues) {
    try {
      let query = `DELETE FROM ${this.tableName} WHERE ptype = $1`;
      const params = [ptype];
      let paramIndex = 2;
      for (let i = 0; i < fieldValues.length; i++) {
        if (fieldValues[i] !== undefined && fieldValues[i] !== null && fieldValues[i] !== '') {
          query += ` AND v${fieldIndex + i} = $${paramIndex++}`;
          params.push(fieldValues[i]);
        }
      }
      const result = await this.database.query(query, params, DB_WRITE);
      if (result.rowCount > 0) {
        // Log the action
        await this.database.logAction('REMOVE_FILTERED_POLICY', fieldValues[0] || 'unknown', null, {
          ptype,
          fieldIndex,
          fieldValues,
          table: this.tableName,
          removed: result.rowCount
        });
        logger.debug(`Removed ${result.rowCount} filtered policy rule(s)`);
      }
      return result.rowCount > 0;
    } catch (error) {
      logger.error('Error removing filtered policy:', error);
      throw error;
    }
  }
  filterRow(row) {
    if (!row) return null;
    const line = [row.ptype];

    // Add non-null values
    for (let i = 0; i < 6; i++) {
      const value = row[`v${i}`];
      if (value !== null && value !== undefined) {
        line.push(value);
      }
    }
    return line.join(', ');
  }
  async isFiltered() {
    return this.filtered;
  }
  async loadFilteredPolicy(model, filter) {
    try {
      // Set filtered state
      this.filtered = true;

      // Build WHERE clause based on filter
      let whereClause = '';
      const params = [];
      let paramIndex = 1;
      if (filter && typeof filter === 'object') {
        const conditions = [];
        if (filter.ptype !== undefined) {
          conditions.push(`ptype = $${paramIndex++}`);
          params.push(filter.ptype);
        }
        for (let i = 0; i < 6; i++) {
          const value = filter[`v${i}`];
          if (value !== undefined && value !== null && value !== '') {
            conditions.push(`v${i} = $${paramIndex++}`);
            params.push(value);
          }
        }
        if (conditions.length > 0) {
          whereClause = `WHERE ${conditions.join(' AND ')}`;
        }
      }
      const query = `SELECT ptype, v0, v1, v2, v3, v4, v5 FROM ${this.tableName} ${whereClause}`;
      const result = await this.database.query(query, params);
      for (const row of result.rows) {
        const line = this.filterRow(row);
        if (line) {
          Helper.loadPolicyLine(line, model);
        }
      }
      logger.debug(`Loaded ${result.rows.length} filtered policy rules from ${this.tableName}`);
    } catch (error) {
      logger.error('Error loading filtered policy:', error);
      throw error;
    }
  }

  // Additional helper methods
  async getPolicyCount() {
    try {
      const result = await this.database.query(`SELECT COUNT(*) as count FROM ${this.tableName}`);
      return parseInt(result.rows[0].count);
    } catch (error) {
      logger.error('Error getting policy count:', error);
      return 0;
    }
  }
  async clearPolicy() {
    try {
      const result = await this.database.query(`DELETE FROM ${this.tableName}`, [], DB_WRITE);

      // Reset filtered state
      this.filtered = false;

      // Log the action
      await this.database.logAction('CLEAR_POLICY', 'ALL', 'ALL', {
        table: this.tableName,
        cleared: result.rowCount
      });
      logger.debug(`Cleared ${result.rowCount} policy rules from ${this.tableName}`);
      return result.rowCount;
    } catch (error) {
      logger.error('Error clearing policy:', error);
      throw error;
    }
  }
  async getTableName() {
    return this.tableName;
  }
  async resetFilteredState() {
    this.filtered = false;
  }

  // Safe policy persistence method that avoids filtered policy issues
  async persistPolicy() {
    try {
      // If we're in a filtered state, reset it first
      if (this.filtered) {
        logger.warn('Adapter is in filtered state, resetting before persistence');
        this.filtered = false;
      }

      // This method is called when we want to persist changes without triggering
      // the filtered policy save issue. We'll just ensure the filtered state is reset.
      logger.debug('Policy persistence completed, filtered state reset');
    } catch (error) {
      logger.error('Error in persistPolicy:', error);
      throw error;
    }
  }

  // Method specifically for adding role inheritance policies
  async addRoleInheritance(role, inheritedRole) {
    try {
      // Check if the inheritance already exists
      const existingQuery = `
        SELECT COUNT(*) as count FROM ${this.tableName} 
        WHERE ptype = 'g' AND v0 = $1 AND v1 = $2
      `;
      const existingResult = await this.database.query(existingQuery, [role, inheritedRole]);
      if (parseInt(existingResult.rows[0].count) > 0) {
        logger.debug(`Role inheritance already exists: ${role} inherits from ${inheritedRole}`);
        return true;
      }

      // Add the role inheritance policy
      const query = `
        INSERT INTO ${this.tableName} (ptype, v0, v1, v2, v3, v4, v5) 
        VALUES ('g', $1, $2, NULL, NULL, NULL, NULL)
      `;
      await this.database.query(query, [role, inheritedRole], DB_WRITE);

      // Log the action
      await this.database.logAction('ADD_ROLE_INHERITANCE', role, inheritedRole, {
        table: this.tableName
      });
      logger.debug(`Added role inheritance: ${role} inherits from ${inheritedRole}`);
      return true;
    } catch (error) {
      logger.error('Error adding role inheritance:', error);
      throw error;
    }
  }
}
module.exports = PgAdapter;

/***/ },

/***/ 457
(module, __unused_webpack_exports, __webpack_require__) {



const logger = __webpack_require__(893);
const {
  getPrimaryDatabase,
  getSecondaryDatabase,
  getReadDatabase,
  initialize: initializeHaPools,
  closeAllConnections,
  shouldRefreshPoolsOnError,
  refreshPoolsIfAllowed,
  healthCheck,
  requiresPrimaryDatabase
} = __webpack_require__(188);

// Load environment variables directly from .env
(__webpack_require__(818).config)();
class Database {
  constructor() {
    this.primaryPool = null;
    this.secondaryPool = null;
    this.isConnected = false;
  }
  async initialize() {
    try {
      await initializeHaPools();
      this.primaryPool = await getPrimaryDatabase();
      this.secondaryPool = await getReadDatabase();

      // Test primary connection
      const client = await this.primaryPool.connect();
      await client.query('SELECT NOW()');
      client.release();
      this.isConnected = true;
      logger.info('HA PostgreSQL pools established successfully', {
        primary: this.primaryPool?.options?.host,
        replicas: this.secondaryPool?.options?.host
      });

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

      // Migrate legacy `roles` → `rbac_roles` (RBAC service DB only; never drop referenced tables)
      await client.query(`DROP TABLE IF EXISTS roles CASCADE`);
      await client.query(`
        CREATE TABLE IF NOT EXISTS rbac_roles (
          id SERIAL PRIMARY KEY,
          role_name VARCHAR(255) UNIQUE NOT NULL,
          product JSONB,
          status VARCHAR(50) DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
          description TEXT,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);

      //CREATE PERMISSION SCHEMA
      await client.query(`CREATE TABLE IF NOT EXISTS permissions (
        id SERIAL PRIMARY KEY,
        permission_name VARCHAR(255) UNIQUE NOT NULL,
        description TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
       )`);

      // Map catalog permissions to roles (by role id and permission id)
      await client.query(`
        CREATE TABLE IF NOT EXISTS role_perms_mappings (
          role_id INT NOT NULL REFERENCES rbac_roles(id) ON DELETE CASCADE,
          perm_id INT NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (role_id, perm_id)
        )
      `);
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_role_perms_mappings_perm_id ON role_perms_mappings(perm_id)
      `);

      // External identity (e.g. IdP subject) mapped to internal role id
      await client.query(`
        CREATE TABLE IF NOT EXISTS external_user_role_mappings (
          id SERIAL PRIMARY KEY,
          external_user_id VARCHAR(512) NOT NULL,
          role_id INT NOT NULL REFERENCES rbac_roles(id) ON DELETE CASCADE,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          UNIQUE (external_user_id, role_id)
        )
      `);
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_external_user_role_external_id
        ON external_user_role_mappings(external_user_id)
      `);
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_external_user_role_role_id
        ON external_user_role_mappings(role_id)
      `);

      // SSO users (Keycloak) — realm-scoped role assignments (separate from local external_user_role_mappings)
      await client.query(`
        CREATE TABLE IF NOT EXISTS sso_user_role_mappings (
          id SERIAL PRIMARY KEY,
          sso_user_id VARCHAR(512) NOT NULL,
          realm VARCHAR(255) NOT NULL,
          keycloak_id VARCHAR(255),
          username VARCHAR(255),
          role_id INT NOT NULL REFERENCES rbac_roles(id) ON DELETE CASCADE,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          UNIQUE (realm, sso_user_id, role_id)
        )
      `);
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_sso_user_role_mappings_realm
        ON sso_user_role_mappings(realm)
      `);
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_sso_user_role_mappings_sso_user
        ON sso_user_role_mappings(sso_user_id)
      `);

      // Best-effort upgrades for databases created before constraints/columns existed
      await client.query(`
        ALTER TABLE role_perms_mappings
        ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      `);
      await client.query(`
        DO $$
        BEGIN
          IF NOT EXISTS (
            SELECT 1 FROM pg_constraint
            WHERE conname = 'role_perms_mappings_pkey'
              AND conrelid = 'role_perms_mappings'::regclass
          ) THEN
            BEGIN
              ALTER TABLE role_perms_mappings ADD CONSTRAINT role_perms_mappings_pkey PRIMARY KEY (role_id, perm_id);
            EXCEPTION
              WHEN duplicate_object THEN NULL;
              WHEN unique_violation THEN NULL;
            END;
          END IF;
        END $$
      `);

      // Create indexes for roles table
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_roles_role_name ON rbac_roles(role_name);
      `);
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_roles_product ON rbac_roles USING GIN (product);
      `);
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_roles_status ON rbac_roles(status);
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

      // Rename legacy catalog permission names → canonical cyb.* / tbiam.* / deployer / approver
      await this.migrateCatalogPermissionNames(client);

      // Default catalog seed: permissions, TB PAM default role, map cyb.user → tbpamadmin (idempotent)
      await client.query(`
        INSERT INTO permissions (permission_name, description)
        VALUES
          ('cyb.admin', 'CyberSIO platform admin'),
          ('cyb.manager', 'CyberSIO platform manager'),
          ('cyb.user', 'CyberSIO platform user'),
          ('tbiam.admin', 'TB IAM admin console (/iam)'),
          ('tbiam.manager', 'TB IAM manager (/iamuser grant access)'),
          ('tbiam.user', 'TB IAM end user (/iamuser)'),
          ('deployer', 'Patch deployment capabilities'),
          ('approver', 'Patch approval workflows'),
          ('super_admin', 'cybersio super admin')
        ON CONFLICT (permission_name) DO UPDATE SET
          description = EXCLUDED.description,
          updated_at = CURRENT_TIMESTAMP
      `);
      // Catalog roles: insert row without product; default product only when column is empty.
      await this.seedCatalogRoleRow(client, {
        roleName: 'tbpamadmin',
        status: 'active',
        description: 'Default TB PAM catalog role',
        defaultProduct: [{
          label: 'tbpam',
          value: 'tbpam'
        }]
      });
      await client.query(`
        INSERT INTO role_perms_mappings (role_id, perm_id)
        SELECT r.id, p.id
        FROM rbac_roles r
        INNER JOIN permissions p ON p.permission_name = 'cyb.user'
        WHERE r.role_name = 'tbpamadmin'
        ON CONFLICT (role_id, perm_id) DO NOTHING
      `);

      // TB IAM catalog: base roles (numbered variants created on sync)
      const tbiamProduct = [{
        label: 'tbiam',
        value: 'tbiam'
      }];
      for (const row of [{
        roleName: 'tbiam-admin',
        description: 'TB IAM admin — /iam console'
      }, {
        roleName: 'tbiam-manager',
        description: 'TB IAM manager — /iamuser'
      }, {
        roleName: 'tbiam-user',
        description: 'TB IAM end user — /iamuser'
      }]) {
        await this.seedCatalogRoleRow(client, {
          roleName: row.roleName,
          status: 'active',
          description: row.description,
          defaultProduct: tbiamProduct
        });
      }
      await client.query(`
        INSERT INTO role_perms_mappings (role_id, perm_id)
        SELECT r.id, p.id
        FROM rbac_roles r
        INNER JOIN permissions p ON (
          (r.role_name = 'tbiam-admin' AND p.permission_name IN ('tbiam.admin', 'cyb.admin'))
          OR (r.role_name = 'tbiam-manager' AND p.permission_name = 'tbiam.manager')
          OR (r.role_name = 'tbiam-user' AND p.permission_name = 'tbiam.user')
        )
        ON CONFLICT (role_id, perm_id) DO NOTHING
      `);

      // Ensure tbiam-admin always has platform + IAM admin catalog perms (additive; never touches product).
      await this.ensureTbiamAdminCatalogDefaults(client);
      logger.info('Default TB PAM and TB IAM catalog roles seeded (idempotent)');

      // CyberSIO platform roles (Add User UI / dropdown-roles)
      const cybersioProduct = JSON.stringify([{
        label: 'cybersio',
        value: 'cybersio'
      }]);
      await client.query(`
        INSERT INTO rbac_roles (role_name, product, status, description)
        VALUES
          ('admin', $1::jsonb, 'active', 'CyberSIO platform admin'),
          ('user', $1::jsonb, 'active', 'CyberSIO platform user'),
          ('super_admin', $1::jsonb, 'active', 'CyberSIO super admin'),
          ('super_user', $1::jsonb, 'active', 'CyberSIO super user')
        ON CONFLICT (role_name) DO UPDATE SET
          status = EXCLUDED.status,
          updated_at = CURRENT_TIMESTAMP
      `, [cybersioProduct]);
      client.release();
      logger.info('Database schema initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize database schema:', error);
      throw error;
    }
  }

  /**
   * Idempotent rename of legacy catalog permission_name values.
   * Preserves role_perms_mappings via stable perm_id (UPDATE on permissions row).
   */
  async migrateCatalogPermissionNames(client) {
    const renames = [['cyb-admin', 'cyb.admin'], ['cyb_admin', 'cyb.admin'], ['cyb-user', 'cyb.user'], ['cyb_user', 'cyb.user'], ['cyb-manager', 'cyb.manager'], ['cyb_manager', 'cyb.manager'], ['tbiam-admin', 'tbiam.admin'], ['tbiam_admin', 'tbiam.admin'], ['tbiam-manager', 'tbiam.manager'], ['tbiam_manager', 'tbiam.manager'], ['tbiam-user', 'tbiam.user'], ['tbiam_user', 'tbiam.user'], ['patch_deployer', 'deployer'], ['patch-deployer', 'deployer'], ['patch deployer', 'deployer']];
    for (const [oldName, newName] of renames) {
      const existing = await client.query(`SELECT id FROM permissions WHERE permission_name = $1`, [oldName]);
      if (!existing.rows.length) continue;
      const target = await client.query(`SELECT id FROM permissions WHERE permission_name = $1`, [newName]);
      if (target.rows.length) {
        const oldId = existing.rows[0].id;
        const newId = target.rows[0].id;
        await client.query(`
            INSERT INTO role_perms_mappings (role_id, perm_id)
            SELECT rpm.role_id, $2
            FROM role_perms_mappings rpm
            WHERE rpm.perm_id = $1
            ON CONFLICT (role_id, perm_id) DO NOTHING
          `, [oldId, newId]);
        await client.query(`DELETE FROM permissions WHERE id = $1`, [oldId]);
        logger.info('Merged legacy catalog permission into canonical name', {
          oldName,
          newName
        });
        continue;
      }
      await client.query(`
          UPDATE permissions
          SET permission_name = $2, updated_at = CURRENT_TIMESTAMP
          WHERE permission_name = $1
        `, [oldName, newName]);
      logger.info('Renamed catalog permission', {
        oldName,
        newName
      });
    }
  }

  /**
   * Insert catalog role if missing. Default product is applied only when product is NULL/empty.
   */
  async seedCatalogRoleRow(client, {
    roleName,
    status,
    description,
    defaultProduct
  }) {
    await client.query(`
        INSERT INTO rbac_roles (role_name, status, description)
        VALUES ($1, $2, $3)
        ON CONFLICT (role_name) DO NOTHING
      `, [roleName, status, description]);
    if (!defaultProduct) return;
    await client.query(`
        UPDATE rbac_roles
        SET product = $1::jsonb
        WHERE role_name = $2
          AND (
            product IS NULL
            OR product = '[]'::jsonb
            OR jsonb_array_length(product) = 0
          )
      `, [JSON.stringify(defaultProduct), roleName]);
  }

  /**
   * Idempotent: ensure tbiam-admin has cyb.admin + tbiam.admin. Never modifies product column.
   */
  async ensureTbiamAdminCatalogDefaults(client = null) {
    const ownedClient = !client;
    const dbClient = client || (await this.primaryPool.connect());
    try {
      await dbClient.query(`
        INSERT INTO role_perms_mappings (role_id, perm_id)
        SELECT r.id, p.id
        FROM rbac_roles r
        INNER JOIN permissions p ON p.permission_name IN ('tbiam.admin', 'cyb.admin')
        WHERE r.role_name = 'tbiam-admin'
        ON CONFLICT (role_id, perm_id) DO NOTHING
      `);
    } finally {
      if (ownedClient) {
        dbClient.release();
      }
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
    const usePrimary = requiresPrimaryDatabase(text, options);
    const isWrite = options.isWrite === true;
    const readFromPrimary = options.readFromPrimary === true;
    let pool;
    let client;
    try {
      pool = usePrimary ? await getPrimaryDatabase() : await getSecondaryDatabase();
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
            operation: isWrite ? 'write' : readFromPrimary ? 'read-primary' : 'read'
          });
        }
        return res;
      }
      const res = await pool.query(text, params);
      const duration = Date.now() - start;
      if (duration > 1000) {
        logger.warn(`Slow query detected: ${duration}ms`, {
          query: text.substring(0, 100) + '...',
          operation: isWrite ? 'write' : readFromPrimary ? 'read-primary' : 'read'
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
        operation: isWrite ? 'write' : readFromPrimary ? 'read-primary' : 'read',
        paramCount: Array.isArray(params) ? params.length : 0
      });
      if (shouldRefreshPoolsOnError(error)) {
        logger.info('Attempting to refresh database connections due to connection error');
        await refreshPoolsIfAllowed();
        try {
          pool = requiresPrimaryDatabase(text, options) ? await getPrimaryDatabase() : await getSecondaryDatabase();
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
    const pool = readOnly ? await getReadDatabase() : await getPrimaryDatabase();
    return await pool.connect();
  }
  async logAction(action, subject, object, details = {}, performedBy = null, ipAddress = null, userAgent = null) {
    try {
      await this.query(`
        INSERT INTO rbac_audit_log (action, subject, object, details, performed_by, ip_address, user_agent)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
      `, [action, subject, object, JSON.stringify(details), performedBy, ipAddress, userAgent], {
        isWrite: true
      });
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
      await closeAllConnections();
      this.primaryPool = null;
      this.secondaryPool = null;
      this.isConnected = false;
      logger.info('Database connection pools closed');
    } catch (error) {
      logger.error('Error closing database connection:', error);
    }
  }
  async checkHealth() {
    return healthCheck();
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
        INSERT INTO rbac_roles (role_name, product, status, description)
        VALUES ($1, $2, $3, $4)
        RETURNING *
      `, [roleName, productArray ? JSON.stringify(productArray) : null, status, description], {
        isWrite: true
      });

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
        SELECT * FROM rbac_roles WHERE role_name = $1
      `, [roleName], {
        readFromPrimary: true
      });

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
      let query = 'SELECT * FROM rbac_roles';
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
      const result = await this.query(query, params, {
        readFromPrimary: true
      });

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
            let productArray = value;
            if (typeof value === 'string') {
              productArray = [{
                label: value,
                value
              }];
            } else if (Array.isArray(value)) {
              productArray = value.map(p => {
                if (typeof p === 'string') {
                  return {
                    label: p,
                    value: p
                  };
                }
                if (p && typeof p === 'object') {
                  const v = p.value != null ? String(p.value) : String(p.label || '');
                  const l = p.label != null ? String(p.label) : v;
                  return v ? {
                    label: l,
                    value: v
                  } : null;
                }
                return null;
              }).filter(Boolean);
            } else if (value === null || value === undefined) {
              productArray = null;
            }
            setClause.push(`${key} = $${paramIndex++}`);
            params.push(productArray && productArray.length > 0 ? JSON.stringify(productArray) : null);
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
        UPDATE rbac_roles 
        SET ${setClause.join(', ')}
        WHERE role_name = $${paramIndex}
        RETURNING *
      `, params, {
        isWrite: true
      });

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
        DELETE FROM rbac_roles WHERE role_name = $1 RETURNING *
      `, [roleName], {
        isWrite: true
      });
      return result.rows[0] || null;
    } catch (error) {
      logger.error('Failed to delete role:', error);
      throw error;
    }
  }
  async getRoleById(roleId) {
    try {
      const result = await this.query(`
        SELECT * FROM rbac_roles WHERE id = $1
      `, [roleId], {
        readFromPrimary: true
      });
      return result.rows[0] || null;
    } catch (error) {
      logger.error('Failed to get role by id:', error);
      throw error;
    }
  }
  async getRoleByNameInsensitive(roleName) {
    try {
      const result = await this.query(`SELECT * FROM rbac_roles WHERE LOWER(role_name) = LOWER($1) LIMIT 1`, [roleName], {
        readFromPrimary: true
      });
      return result.rows[0] || null;
    } catch (error) {
      logger.error('Failed to get role by name:', error);
      throw error;
    }
  }

  // Catalog permissions table (distinct from Casbin policy tuples)
  async createPermission(permissionName, description = null) {
    const result = await this.query(`
        INSERT INTO permissions (permission_name, description)
        VALUES ($1, $2)
        RETURNING *
      `, [permissionName, description], {
      isWrite: true
    });
    return result.rows[0];
  }
  async getPermissionById(id) {
    const result = await this.query(`SELECT * FROM permissions WHERE id = $1`, [id]);
    return result.rows[0] || null;
  }
  async getPermissionByName(permissionName) {
    const result = await this.query(`SELECT * FROM permissions WHERE permission_name = $1`, [permissionName]);
    return result.rows[0] || null;
  }
  async listPermissions({
    search,
    limit = 200,
    offset = 0
  } = {}) {
    const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 200, 1), 500);
    const safeOffset = Math.max(parseInt(offset, 10) || 0, 0);
    let query = `SELECT * FROM permissions`;
    const params = [];
    if (search) {
      params.push(`%${search}%`);
      query += ` WHERE permission_name ILIKE $1 OR description ILIKE $1`;
    }
    const limPlaceholder = `$${params.length + 1}`;
    const offPlaceholder = `$${params.length + 2}`;
    params.push(safeLimit, safeOffset);
    query += ` ORDER BY permission_name LIMIT ${limPlaceholder} OFFSET ${offPlaceholder}`;
    const result = await this.query(query, params);
    return result.rows;
  }
  async updatePermission(id, updates) {
    const allowed = ['permission_name', 'description'];
    const setClause = [];
    const params = [];
    let i = 1;
    for (const [key, value] of Object.entries(updates)) {
      if (!allowed.includes(key)) continue;
      setClause.push(`${key} = $${i++}`);
      params.push(value);
    }
    if (setClause.length === 0) {
      throw new Error('No valid fields to update');
    }
    setClause.push('updated_at = CURRENT_TIMESTAMP');
    params.push(id);
    const result = await this.query(`
        UPDATE permissions SET ${setClause.join(', ')}
        WHERE id = $${i}
        RETURNING *
      `, params, {
      isWrite: true
    });
    return result.rows[0] || null;
  }
  async deletePermission(id) {
    const result = await this.query(`DELETE FROM permissions WHERE id = $1 RETURNING *`, [id], {
      isWrite: true
    });
    return result.rows[0] || null;
  }
  async addRolePermissionMapping(roleId, permId) {
    await this.query(`
        INSERT INTO role_perms_mappings (role_id, perm_id)
        VALUES ($1, $2)
        ON CONFLICT (role_id, perm_id) DO NOTHING
      `, [roleId, permId], {
      isWrite: true
    });
  }
  async removeRolePermissionMapping(roleId, permId) {
    const result = await this.query(`DELETE FROM role_perms_mappings WHERE role_id = $1 AND perm_id = $2 RETURNING *`, [roleId, permId], {
      isWrite: true
    });
    return result.rows[0] || null;
  }
  async setRolePermissionMappings(roleId, permIds) {
    const client = await this.getClient(false);
    try {
      await client.query('BEGIN');
      await client.query(`DELETE FROM role_perms_mappings WHERE role_id = $1`, [roleId]);
      for (const permId of permIds) {
        await client.query(`INSERT INTO role_perms_mappings (role_id, perm_id) VALUES ($1, $2)`, [roleId, permId]);
      }
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }
  async listPermissionsForRole(roleId) {
    const result = await this.query(`
        SELECT p.*
        FROM permissions p
        INNER JOIN role_perms_mappings m ON m.perm_id = p.id
        WHERE m.role_id = $1
        ORDER BY p.permission_name
      `, [roleId]);
    return result.rows;
  }

  /**
   * Catalog permission ids per role (role_perms_mappings + permissions).
   * @param {number[]} roleIds
   * @returns {Promise<Map<number, number[]>>}
   */
  async listPermissionIdsByRoleIds(roleIds) {
    const map = new Map();
    if (!roleIds || roleIds.length === 0) {
      return map;
    }
    const result = await this.query(`
        SELECT m.role_id, m.perm_id
        FROM role_perms_mappings m
        INNER JOIN permissions p ON p.id = m.perm_id
        WHERE m.role_id = ANY($1::int[])
        ORDER BY m.role_id, p.permission_name
      `, [roleIds]);
    for (const row of result.rows) {
      if (!map.has(row.role_id)) map.set(row.role_id, []);
      map.get(row.role_id).push(row.perm_id);
    }
    return map;
  }
  async addExternalUserRole(externalUserId, roleId) {
    const result = await this.query(`
        INSERT INTO external_user_role_mappings (external_user_id, role_id)
        VALUES ($1, $2)
        ON CONFLICT (external_user_id, role_id) DO NOTHING
        RETURNING *
      `, [externalUserId, roleId], {
      isWrite: true
    });
    return result.rows[0] || null;
  }
  async removeExternalUserRole(externalUserId, roleId) {
    const result = await this.query(`
        DELETE FROM external_user_role_mappings
        WHERE external_user_id = $1 AND role_id = $2
        RETURNING *
      `, [externalUserId, roleId], {
      isWrite: true
    });
    return result.rows[0] || null;
  }
  async listExternalUserRoles(externalUserId) {
    const result = await this.query(`
        SELECT m.id AS mapping_id, m.external_user_id, m.role_id, m.created_at,
               r.role_name, r.status, r.description
        FROM external_user_role_mappings m
        INNER JOIN rbac_roles r ON r.id = m.role_id
        WHERE m.external_user_id = $1
        ORDER BY r.role_name
      `, [externalUserId]);
    return result.rows;
  }

  /**
   * Flat rows for one external user: each mapping × permission row (LEFT JOIN permissions).
   */
  async getExternalUserProfileDetailRows(externalUserId) {
    const result = await this.query(`
        SELECT
          m.id AS mapping_id,
          m.external_user_id,
          m.role_id,
          m.created_at AS mapping_created_at,
          r.role_name,
          r.product,
          r.status AS role_status,
          r.description AS role_description,
          p.id AS permission_id,
          p.permission_name,
          p.description AS permission_description
        FROM external_user_role_mappings m
        INNER JOIN rbac_roles r ON r.id = m.role_id
        LEFT JOIN role_perms_mappings rpm ON rpm.role_id = r.id
        LEFT JOIN permissions p ON p.id = rpm.perm_id
        WHERE m.external_user_id = $1
        ORDER BY m.id, p.permission_name NULLS LAST
      `, [externalUserId]);
    return result.rows;
  }
  async createExternalUserRoleMappingStrict(externalUserId, roleId) {
    const result = await this.query(`
        INSERT INTO external_user_role_mappings (external_user_id, role_id)
        VALUES ($1, $2)
        RETURNING *
      `, [externalUserId, roleId], {
      isWrite: true
    });
    return result.rows[0];
  }
  async getExternalUserRoleMappingById(id) {
    const result = await this.query(`
        SELECT m.id, m.external_user_id, m.role_id, m.created_at,
               r.role_name, r.status AS role_status, r.description AS role_description
        FROM external_user_role_mappings m
        INNER JOIN rbac_roles r ON r.id = m.role_id
        WHERE m.id = $1
      `, [id]);
    return result.rows[0] || null;
  }
  async listExternalUserRoleMappings({
    external_user_id,
    role_id,
    limit = 200,
    offset = 0
  } = {}) {
    const params = [];
    const where = [];
    let i = 1;
    if (external_user_id !== undefined && external_user_id !== null && String(external_user_id).length > 0) {
      where.push(`m.external_user_id = $${i++}`);
      params.push(external_user_id);
    }
    if (role_id !== undefined && role_id !== null && String(role_id).length > 0) {
      const rid = parseInt(role_id, 10);
      if (!Number.isNaN(rid)) {
        where.push(`m.role_id = $${i++}`);
        params.push(rid);
      }
    }
    const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 200, 1), 500);
    const safeOffset = Math.max(parseInt(offset, 10) || 0, 0);
    let sql = `
      SELECT m.id, m.external_user_id, m.role_id, m.created_at,
             r.role_name, r.status AS role_status, r.description AS role_description
      FROM external_user_role_mappings m
      INNER JOIN rbac_roles r ON r.id = m.role_id
    `;
    if (where.length) sql += ` WHERE ${where.join(' AND ')}`;
    sql += ` ORDER BY m.created_at DESC, m.id DESC LIMIT $${i++} OFFSET $${i++}`;
    params.push(safeLimit, safeOffset);
    const result = await this.query(sql, params);
    return result.rows;
  }
  async updateExternalUserRoleMapping(id, updates) {
    const allowed = ['external_user_id', 'role_id'];
    const setClause = [];
    const params = [];
    let idx = 1;
    for (const key of allowed) {
      if (updates[key] !== undefined) {
        setClause.push(`${key} = $${idx++}`);
        params.push(updates[key]);
      }
    }
    if (setClause.length === 0) {
      throw new Error('No valid fields to update');
    }
    params.push(id);
    const result = await this.query(`
        UPDATE external_user_role_mappings
        SET ${setClause.join(', ')}
        WHERE id = $${idx}
        RETURNING id
      `, params, {
      isWrite: true
    });
    if (!result.rows[0]) return null;
    return this.getExternalUserRoleMappingById(id);
  }
  async deleteExternalUserRoleMappingById(id) {
    const result = await this.query(`DELETE FROM external_user_role_mappings WHERE id = $1 RETURNING *`, [id], {
      isWrite: true
    });
    return result.rows[0] || null;
  }

  /**
   * Change catalog role for a mapping identified by (external_user_id, current role_id).
   * @returns {Promise<object|null>} updated row (no join) or null if no row matched
   */
  async updateExternalUserRoleMappingNewRole(externalUserId, currentRoleId, newRoleId) {
    const result = await this.query(`
        UPDATE external_user_role_mappings
        SET role_id = $1
        WHERE external_user_id = $2 AND role_id = $3
        RETURNING *
      `, [newRoleId, externalUserId, currentRoleId], {
      isWrite: true
    });
    return result.rows[0] || null;
  }
  async listSsoUserRoleMappings({
    sso_user_id,
    realm,
    limit = 200,
    offset = 0
  } = {}) {
    const params = [];
    const where = [];
    let i = 1;
    if (sso_user_id) {
      where.push(`m.sso_user_id = $${i++}`);
      params.push(String(sso_user_id));
    }
    if (realm) {
      where.push(`m.realm = $${i++}`);
      params.push(String(realm));
    }
    const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 200, 1), 500);
    const safeOffset = Math.max(parseInt(offset, 10) || 0, 0);
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const result = await this.query(`
        SELECT m.id, m.sso_user_id, m.realm, m.keycloak_id, m.username, m.role_id, m.created_at,
               r.role_name, r.status AS role_status, r.description AS role_description
        FROM sso_user_role_mappings m
        INNER JOIN rbac_roles r ON r.id = m.role_id
        ${whereSql}
        ORDER BY m.created_at DESC
        LIMIT $${i++} OFFSET $${i++}
      `, [...params, safeLimit, safeOffset]);
    return result.rows;
  }
  async getSsoUserProfileDetailRows(ssoUserId, realm) {
    const result = await this.query(`
        SELECT
          m.id AS mapping_id,
          m.sso_user_id,
          m.realm,
          m.keycloak_id,
          m.username,
          m.role_id,
          m.created_at AS mapping_created_at,
          r.role_name,
          r.product,
          r.status AS role_status,
          r.description AS role_description,
          p.id AS permission_id,
          p.permission_name,
          p.description AS permission_description
        FROM sso_user_role_mappings m
        INNER JOIN rbac_roles r ON r.id = m.role_id
        LEFT JOIN role_perms_mappings rpm ON rpm.role_id = r.id
        LEFT JOIN permissions p ON p.id = rpm.perm_id
        WHERE m.sso_user_id = $1 AND m.realm = $2
        ORDER BY m.id, p.permission_name NULLS LAST
      `, [ssoUserId, realm]);
    return result.rows;
  }
  async deleteSsoUserRoleMappingsExcept(ssoUserId, realm, keepRoleIds = []) {
    const ids = (Array.isArray(keepRoleIds) ? keepRoleIds : []).map(id => parseInt(id, 10)).filter(id => !Number.isNaN(id));
    if (ids.length === 0) {
      await this.query(`DELETE FROM sso_user_role_mappings WHERE sso_user_id = $1 AND realm = $2`, [ssoUserId, realm], {
        isWrite: true
      });
      return;
    }
    await this.query(`DELETE FROM sso_user_role_mappings
       WHERE sso_user_id = $1 AND realm = $2 AND role_id <> ALL($3::int[])`, [ssoUserId, realm, ids], {
      isWrite: true
    });
  }
  async upsertSsoUserRoleMapping({
    sso_user_id,
    realm,
    keycloak_id,
    username,
    role_id
  }) {
    const result = await this.query(`
        INSERT INTO sso_user_role_mappings (sso_user_id, realm, keycloak_id, username, role_id)
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (realm, sso_user_id, role_id)
        DO UPDATE SET
          keycloak_id = COALESCE(EXCLUDED.keycloak_id, sso_user_role_mappings.keycloak_id),
          username = COALESCE(EXCLUDED.username, sso_user_role_mappings.username)
        RETURNING *
      `, [sso_user_id, realm, keycloak_id || null, username || null, role_id], {
      isWrite: true
    });
    return result.rows[0];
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

/***/ },

/***/ 188
(module, __unused_webpack_exports, __webpack_require__) {



function ownKeys(e, r) { var t = Object.keys(e); if (Object.getOwnPropertySymbols) { var o = Object.getOwnPropertySymbols(e); r && (o = o.filter(function (r) { return Object.getOwnPropertyDescriptor(e, r).enumerable; })), t.push.apply(t, o); } return t; }
function _objectSpread(e) { for (var r = 1; r < arguments.length; r++) { var t = null != arguments[r] ? arguments[r] : {}; r % 2 ? ownKeys(Object(t), !0).forEach(function (r) { _defineProperty(e, r, t[r]); }) : Object.getOwnPropertyDescriptors ? Object.defineProperties(e, Object.getOwnPropertyDescriptors(t)) : ownKeys(Object(t)).forEach(function (r) { Object.defineProperty(e, r, Object.getOwnPropertyDescriptor(t, r)); }); } return e; }
function _defineProperty(e, r, t) { return (r = _toPropertyKey(r)) in e ? Object.defineProperty(e, r, { value: t, enumerable: !0, configurable: !0, writable: !0 }) : e[r] = t, e; }
function _toPropertyKey(t) { var i = _toPrimitive(t, "string"); return "symbol" == typeof i ? i : i + ""; }
function _toPrimitive(t, r) { if ("object" != typeof t || !t) return t; var e = t[Symbol.toPrimitive]; if (void 0 !== e) { var i = e.call(t, r || "default"); if ("object" != typeof i) return i; throw new TypeError("@@toPrimitive must return a primitive value."); } return ("string" === r ? String : Number)(t); }
(__webpack_require__(818).config)();
const {
  Pool
} = __webpack_require__(449);
const EventEmitter = __webpack_require__(261);
const {
  parsePgHosts
} = __webpack_require__(329);
const pgHosts = parsePgHosts();
console.log('pgHosts', pgHosts);
const dbConfig = {
  user: process.env.DB_USER || process.env.PGUSER,
  password: process.env.DB_PASSWORD || process.env.PGPASSWORD,
  database: process.env.DB_NAME || process.env.PGDATABASE,
  port: process.env.DB_PORT || process.env.PGPORT || 5432,
  max: 1000,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000
};
const dbEventEmitter = new EventEmitter();
const createPool = host => {
  const pool = new Pool(_objectSpread(_objectSpread({}, dbConfig), {}, {
    host
  }));
  pool.on('connect', () => {
    console.log(`Connected to PostgreSQL at ${host}`);
  });
  pool.on('error', err => {
    console.error(`Unexpected DB error on ${host}:`, err);
    dbEventEmitter.emit('dbError', {
      host,
      error: err
    });
  });
  pool.on('remove', () => {
    console.log(`Client removed from pool at ${host}`);
  });
  return pool;
};
const isHealthy = async pool => {
  if (!isPoolUsable(pool)) {
    return false;
  }
  let client;
  try {
    client = await pool.connect();
    await client.query('SELECT 1');
    return true;
  } catch (err) {
    logUnhealthyOnce('Error checking health for host', pool.options.host);
    return false;
  } finally {
    if (client) client.release();
  }
};
const getDatabaseStatus = async pool => {
  let client;
  try {
    client = await pool.connect();
    const [recovery, version, uptime] = await Promise.all([client.query('SELECT pg_is_in_recovery() AS is_recovery'), client.query('SELECT version()'), client.query('SELECT pg_postmaster_start_time() AS start_time')]);
    return {
      host: pool.options.host,
      isPrimary: !recovery.rows[0].is_recovery,
      version: version.rows[0].version,
      startTime: uptime.rows[0].start_time,
      healthy: true
    };
  } catch (err) {
    console.error(`Error getting status for host ${pool.options.host}: ${err.message}`);
    return {
      host: pool.options.host,
      isPrimary: false,
      healthy: false,
      error: err.message
    };
  } finally {
    if (client) client.release();
  }
};
let primaryDBPool = null;
let replicaPools = [];
let allPools = new Map();
let readRoundRobinIndex = 0;
let loggedPrimaryReadFallback = false;
let updateInFlight = null;
let initPromise = null;
let initialized = false;
let healthMonitorStarted = false;
let lastPoolRefreshAt = 0;
let lastPrimaryHealthCheckAt = 0;
let lastUnhealthyLogAt = 0;
const POOL_REFRESH_COOLDOWN_MS = 30000;
const PRIMARY_HEALTH_CHECK_COOLDOWN_MS = 10000;
const UNHEALTHY_LOG_COOLDOWN_MS = 10000;
const isPoolUsable = pool => Boolean(pool && !pool.ending);
const logUnhealthyOnce = (message, detail) => {
  const now = Date.now();
  if (now - lastUnhealthyLogAt < UNHEALTHY_LOG_COOLDOWN_MS) {
    return;
  }
  lastUnhealthyLogAt = now;
  console.error(detail ? `${message} ${detail}` : message);
};
const detachPoolReferences = pool => {
  if (!pool) return;
  if (primaryDBPool === pool) {
    primaryDBPool = null;
  }
  replicaPools = replicaPools.filter(replica => replica !== pool);
};
const clearDatabasePools = () => {
  primaryDBPool = null;
  replicaPools = [];
  allPools.clear();
};
const endPoolSafely = async pool => {
  if (!isPoolUsable(pool)) return;
  detachPoolReferences(pool);
  try {
    await pool.end();
  } catch (err) {
    console.error(`Error closing pool for ${pool.options?.host}: ${err.message}`);
  }
};
const resolveWriteOption = (options = {}) => {
  if (options.write !== undefined) {
    return options.write;
  }
  if (options.preferSecondary !== undefined) {
    return !options.preferSecondary;
  }
  if (options.isWrite !== undefined) {
    return options.isWrite;
  }
  if (options.readFromPrimary !== undefined) {
    return options.readFromPrimary;
  }
  return false;
};
const requiresPrimaryDatabase = (sql, options = {}) => {
  if (options.isWrite === true || options.write === true) {
    return true;
  }
  if (options.readFromPrimary === true) {
    return true;
  }
  if (options.isWrite === false || options.write === false || options.preferSecondary === true) {
    return /\bFOR\s+UPDATE\b/i.test(String(sql));
  }
  const normalized = String(sql).trim().replace(/^\s*--[^\n]*\n/gm, '').trim();
  if (/^(INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|TRUNCATE|GRANT|REVOKE|BEGIN|COMMIT|ROLLBACK|SAVEPOINT|RELEASE|LOCK)\b/i.test(normalized)) {
    return true;
  }
  if (/\bFOR\s+UPDATE\b/i.test(normalized)) {
    return true;
  }
  return false;
};
const runUpdatePrimaryAndSecondary = async () => {
  console.log('Updating primary and replica database configuration...');
  let newPrimary = null;
  const newReplicas = [];
  const statuses = [];
  const nextPools = new Map();
  for (const host of pgHosts) {
    let pool = allPools.get(host);
    if (!isPoolUsable(pool)) {
      pool = createPool(host);
    }
    const healthy = await isHealthy(pool);
    const status = healthy ? await getDatabaseStatus(pool) : {
      host,
      isPrimary: false,
      healthy: false,
      error: 'unhealthy'
    };
    statuses.push(status);
    if (healthy) {
      nextPools.set(host, pool);
      if (status.isPrimary && !newPrimary) {
        newPrimary = pool;
        console.log(`Primary database set to: ${host}`);
      } else if (!status.isPrimary) {
        newReplicas.push(pool);
        console.log(`Read replica available: ${host}`);
      } else {
        console.log(`Additional primary detected (ignored): ${host}`);
      }
    } else {
      logUnhealthyOnce('Host is unhealthy and will not be used.', host);
      await endPoolSafely(pool);
    }
  }
  const singleHostConfig = pgHosts.length === 1;
  if (singleHostConfig && newPrimary) {
    console.log('Single-database mode — reads and writes use primary');
  } else if (!singleHostConfig && newPrimary && newReplicas.length > 0) {
    console.log(`Multi-database mode — writes on primary, reads on ${newReplicas.length} replica(s)`);
  } else if (!newPrimary && newReplicas.length > 0) {
    newPrimary = newReplicas.shift();
    console.log(`No primary detected, promoting ${newPrimary.options.host} for writes`);
  } else if (!newPrimary && newReplicas.length === 0) {
    clearDatabasePools();
    throw new Error('No healthy databases available');
  }
  for (const [host, pool] of allPools) {
    if (!nextPools.has(host)) {
      await endPoolSafely(pool);
    }
  }
  if (primaryDBPool && primaryDBPool !== newPrimary && allPools.has(primaryDBPool.options.host)) {
    const stillUsed = newPrimary === primaryDBPool || newReplicas.some(pool => pool === primaryDBPool);
    if (!stillUsed) {
      await endPoolSafely(primaryDBPool);
    }
  }
  for (const oldReplica of replicaPools) {
    const stillUsed = oldReplica === newPrimary || newReplicas.some(pool => pool === oldReplica);
    if (!stillUsed && allPools.has(oldReplica.options.host)) {
      await endPoolSafely(oldReplica);
    }
  }
  primaryDBPool = newPrimary;
  replicaPools = newReplicas;
  allPools = nextPools;
  readRoundRobinIndex = 0;
  loggedPrimaryReadFallback = false;
  lastPoolRefreshAt = Date.now();
  console.log(`Database roles updated. Primary: ${primaryDBPool?.options.host}, Replicas: ${replicaPools.map(pool => pool.options.host).join(', ') || 'None'}`);
  dbEventEmitter.emit('statusUpdate', {
    primary: primaryDBPool?.options.host,
    secondary: replicaPools[0]?.options.host || null,
    replicas: replicaPools.map(pool => pool.options.host),
    allStatuses: statuses
  });
  return statuses;
};
const updatePrimaryAndSecondary = async () => {
  if (!updateInFlight) {
    updateInFlight = runUpdatePrimaryAndSecondary().finally(() => {
      updateInFlight = null;
    });
  }
  return updateInFlight;
};
const getPrimaryDatabase = async () => {
  if (updateInFlight) {
    await updateInFlight;
  }
  if (!isPoolUsable(primaryDBPool)) {
    primaryDBPool = null;
    await updatePrimaryAndSecondary();
  }
  const now = Date.now();
  if (isPoolUsable(primaryDBPool) && now - lastPrimaryHealthCheckAt >= PRIMARY_HEALTH_CHECK_COOLDOWN_MS) {
    lastPrimaryHealthCheckAt = now;
    if (!(await isHealthy(primaryDBPool))) {
      console.warn('Primary database is unhealthy, refreshing pools...');
      primaryDBPool = null;
      replicaPools = replicaPools.filter(isPoolUsable);
      await refreshPoolsIfAllowed({
        force: true
      });
    }
  }
  if (!isPoolUsable(primaryDBPool)) {
    await updatePrimaryAndSecondary();
  }
  if (!isPoolUsable(primaryDBPool)) {
    throw new Error('No healthy databases available');
  }
  return primaryDBPool;
};
const getReadDatabase = async () => {
  if (updateInFlight) {
    await updateInFlight;
  }
  if (!isPoolUsable(primaryDBPool)) {
    await updatePrimaryAndSecondary();
  }
  const usableReplicas = replicaPools.filter(isPoolUsable);
  if (usableReplicas.length === 0) {
    if (!loggedPrimaryReadFallback) {
      console.log('No read replicas — routing reads to primary');
      loggedPrimaryReadFallback = true;
    }
    return getPrimaryDatabase();
  }
  const index = readRoundRobinIndex % usableReplicas.length;
  readRoundRobinIndex = (index + 1) % usableReplicas.length;
  return usableReplicas[index];
};
const getSecondaryDatabase = async () => getReadDatabase();
const getDatabase = async (options = {}) => {
  const write = typeof options === 'boolean' ? !options : resolveWriteOption(options);
  return write ? getPrimaryDatabase() : getReadDatabase();
};
const executeQuery = async (query, params = [], options = {}) => {
  const write = requiresPrimaryDatabase(query, options);
  const {
    retries = 1
  } = options;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const pool = write ? await getPrimaryDatabase() : await getReadDatabase();
      const client = await pool.connect();
      try {
        return await client.query(query, params);
      } finally {
        client.release();
      }
    } catch (err) {
      console.error(`Query attempt ${attempt + 1} failed (${write ? 'write' : 'read'}):`, err.message);
      if (attempt === retries) {
        throw err;
      }
      console.log('Attempting to update database configuration...');
      await updatePrimaryAndSecondary();
    }
  }
};
const getAllDatabaseStatuses = async () => {
  const statuses = [];
  for (const [, pool] of allPools) {
    statuses.push(await getDatabaseStatus(pool));
  }
  return statuses;
};
const closeAllConnections = async () => {
  console.log('Closing all database connections...');
  for (const [host, pool] of allPools) {
    try {
      await endPoolSafely(pool);
      console.log(`Closed connections for ${host}`);
    } catch (err) {
      console.error(`Error closing connections for ${host}:`, err.message);
    }
  }
  clearDatabasePools();
  initialized = false;
};
const healthCheck = async () => {
  const statuses = await getAllDatabaseStatuses();
  const healthyCount = statuses.filter(s => s.healthy).length;
  const primaryCount = statuses.filter(s => s.isPrimary && s.healthy).length;
  const replicaCount = statuses.filter(s => !s.isPrimary && s.healthy).length;
  return {
    healthy: healthyCount > 0,
    deploymentMode: replicaCount > 0 ? 'multi' : 'single',
    configuredHosts: pgHosts.length,
    totalDatabases: statuses.length,
    healthyDatabases: healthyCount,
    primaryDatabases: primaryCount,
    replicaDatabases: replicaCount,
    statuses
  };
};
const shouldRefreshPoolsOnError = error => {
  const message = String(error?.message || '');
  const code = error?.code;
  if (code === '53300') {
    return false;
  }
  if (message.includes('too many clients') || message.includes('remaining connection slots are reserved')) {
    return false;
  }
  return message.includes('connection') || code === 'ECONNRESET' || code === '57P01' || code === '08006';
};
const refreshPoolsIfAllowed = async (options = {}) => {
  const force = options === true || options.force === true;
  const now = Date.now();
  if (!force && now - lastPoolRefreshAt < POOL_REFRESH_COOLDOWN_MS) {
    return;
  }
  try {
    await updatePrimaryAndSecondary();
  } catch (err) {
    if (!isPoolUsable(primaryDBPool)) {
      clearDatabasePools();
    }
    throw err;
  }
};
const startHealthMonitoring = () => {
  if (healthMonitorStarted) return;
  healthMonitorStarted = true;
  setInterval(async () => {
    try {
      if (!isPoolUsable(primaryDBPool)) {
        await refreshPoolsIfAllowed({
          force: true
        });
        return;
      }
      const now = Date.now();
      if (now - lastPrimaryHealthCheckAt < PRIMARY_HEALTH_CHECK_COOLDOWN_MS) {
        return;
      }
      lastPrimaryHealthCheckAt = now;
      if (!(await isHealthy(primaryDBPool))) {
        console.warn('Periodic health check failed, refreshing pools...');
        primaryDBPool = null;
        await refreshPoolsIfAllowed({
          force: true
        });
      }
    } catch (err) {
      logUnhealthyOnce('Health monitoring error:', err.message);
    }
  }, 30000);
};
process.on('SIGINT', async () => {
  console.log('Received SIGINT, closing database connections...');
  await closeAllConnections();
  process.exit(0);
});
process.on('SIGTERM', async () => {
  console.log('Received SIGTERM, closing database connections...');
  await closeAllConnections();
  process.exit(0);
});
const initialize = async () => {
  if (initialized) return;
  if (!initPromise) {
    initPromise = (async () => {
      try {
        await updatePrimaryAndSecondary();
        startHealthMonitoring();
        const mode = replicaPools.length > 0 ? `multi-node (${replicaPools.length} replica(s))` : 'single-node';
        console.log(`Database system initialized (${mode})`);
        initialized = true;
      } catch (err) {
        console.error('Failed to initialize database system:', err.message);
        throw err;
      } finally {
        initPromise = null;
      }
    })();
  }
  return initPromise;
};
module.exports = {
  getPrimaryDatabase,
  getReadDatabase,
  getSecondaryDatabase,
  getDatabase,
  executeQuery,
  updatePrimaryAndSecondary,
  getAllDatabaseStatuses,
  healthCheck,
  closeAllConnections,
  initialize,
  shouldRefreshPoolsOnError,
  refreshPoolsIfAllowed,
  requiresPrimaryDatabase,
  dbEventEmitter,
  parsePgHosts,
  getPgHosts: () => [...pgHosts],
  isSingleNodeMode: () => pgHosts.length === 1 || replicaPools.length === 0
};

/***/ },

/***/ 329
(module) {



/**
 * Parse DB_HOST / PGHOST for single or multi-node Postgres.
 * Supports: "10.0.0.1", ["10.0.0.1"], ["10.0.0.1","10.0.0.2"]
 */
function parsePgHosts(raw) {
  const value = raw ?? process.env.DB_HOST ?? process.env.PGHOST ?? 'localhost';
  const trimmed = String(value).trim();
  if (!trimmed) return ['localhost'];
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        const hosts = parsed.map(h => String(h).trim()).filter(Boolean);
        if (hosts.length > 0) return hosts;
      }
    } catch (_) {
      const inner = trimmed.slice(1, -1);
      const hosts = inner.split(',').map(h => h.replace(/['"]/g, '').trim()).filter(Boolean);
      if (hosts.length > 0) return hosts;
    }
  }
  return [trimmed];
}
module.exports = {
  parsePgHosts
};

/***/ },

/***/ 906
(module, __unused_webpack_exports, __webpack_require__) {



const httpStatus = __webpack_require__(773);
const authorizationService = __webpack_require__(734);
const ApiResponse = __webpack_require__(350);
const catchAsync = __webpack_require__(920);
const logger = __webpack_require__(893);
const checkAuthorization = catchAsync(async (req, res) => {
  const {
    subject,
    object,
    action,
    type = 'rbac',
    environment = {}
  } = req.body;
  logger.info(`Authorization check: ${type.toUpperCase()} - ${subject} -> ${object} -> ${action}`);
  let result;
  if (type === 'rbac') {
    result = await authorizationService.enforceRBAC(subject, object, action, environment);
  } else if (type === 'abac') {
    result = await authorizationService.enforceABAC(subject, object, action, environment);
  } else {
    return res.status(httpStatus.BAD_REQUEST).json(new ApiResponse(httpStatus.BAD_REQUEST, null, 'Invalid authorization type. Must be "rbac" or "abac"', false));
  }
  const responseData = {
    authorized: result,
    subject,
    object,
    action,
    type,
    environment,
    timestamp: new Date().toISOString()
  };
  logger.info(`Authorization result: ${result ? 'ALLOWED' : 'DENIED'}`);
  res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, responseData, `Authorization check completed - ${result ? 'Allowed' : 'Denied'}`));
});
const checkBulkAuthorization = catchAsync(async (req, res) => {
  const {
    requests
  } = req.body;
  if (!Array.isArray(requests) || requests.length === 0) {
    return res.status(httpStatus.BAD_REQUEST).json(new ApiResponse(httpStatus.BAD_REQUEST, null, 'Requests must be a non-empty array', false));
  }
  logger.info(`Bulk authorization check: ${requests.length} requests`);
  const results = await authorizationService.checkBulkPermissions(requests);
  const summary = {
    total: results.length,
    authorized: results.filter(r => r.authorized).length,
    denied: results.filter(r => !r.authorized).length,
    results
  };
  logger.info(`Bulk authorization completed: ${summary.authorized}/${summary.total} authorized`);
  res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, summary, 'Bulk authorization check completed'));
});
const getUserPermissions = catchAsync(async (req, res) => {
  const {
    userId
  } = req.params;
  logger.info(`Getting permissions for user: ${userId}`);
  const roles = await authorizationService.getUserRoles(userId);
  const permissions = await Promise.all(roles.map(role => authorizationService.getPermissionsForRole(role)));
  const flatPermissions = permissions.flat();
  const responseData = {
    userId,
    roles,
    permissions: flatPermissions,
    permissionCount: flatPermissions.length,
    timestamp: new Date().toISOString()
  };
  res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, responseData, 'User permissions retrieved successfully'));
});
const getSystemStats = catchAsync(async (req, res) => {
  const cacheStats = authorizationService.getCacheStats();
  const allPolicies = await authorizationService.getAllPolicies();
  const allRoles = await authorizationService.getAllRoles();
  const dbStats = await authorizationService.getDatabaseStats();
  const stats = {
    service: {
      healthy: authorizationService.isHealthy(),
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      timestamp: new Date().toISOString()
    },
    cache: cacheStats,
    database: dbStats,
    policies: {
      rbac: {
        roles: allRoles.length,
        policies: allPolicies.rbac.policies.length,
        groupings: allPolicies.rbac.grouping.length
      },
      abac: {
        policies: allPolicies.abac.policies.length
      }
    }
  };
  res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, stats, 'System statistics retrieved successfully'));
});
const clearCache = catchAsync(async (req, res) => {
  authorizationService.clearCache();
  logger.info('Authorization cache cleared by admin request');
  res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, {
    cleared: true,
    timestamp: new Date().toISOString()
  }, 'Cache cleared successfully'));
});
const getAuditLogs = catchAsync(async (req, res) => {
  const {
    limit = 100,
    offset = 0,
    subject,
    action,
    dateFrom,
    dateTo
  } = req.query;
  const filters = {};
  if (subject) filters.subject = subject;
  if (action) filters.action = action;
  if (dateFrom) filters.dateFrom = dateFrom;
  if (dateTo) filters.dateTo = dateTo;
  const logs = await authorizationService.getAuditLogs(parseInt(limit), parseInt(offset), filters);
  res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, {
    logs,
    count: logs.length,
    limit: parseInt(limit),
    offset: parseInt(offset),
    filters
  }, 'Audit logs retrieved successfully'));
});
module.exports = {
  checkAuthorization,
  checkBulkAuthorization,
  getUserPermissions,
  getSystemStats,
  clearCache,
  getAuditLogs
};

/***/ },

/***/ 107
(module, __unused_webpack_exports, __webpack_require__) {



const httpStatus = __webpack_require__(773);
const authorizationService = __webpack_require__(734);
const database = __webpack_require__(457);
const ApiResponse = __webpack_require__(350);
const catchAsync = __webpack_require__(920);
const logger = __webpack_require__(893);

// --- Catalog permissions (Postgres `permissions` table) ---

const createCatalogPermissions = catchAsync(async (req, res) => {
  const {
    permission_name,
    permission_names,
    description = null
  } = req.body;
  const names = permission_names ?? permission_name;
  if (names === undefined || names === null) {
    return res.status(httpStatus.BAD_REQUEST).json(new ApiResponse(httpStatus.BAD_REQUEST, null, 'permission_name or permission_names is required', false));
  }
  const list = Array.isArray(names) ? names : [names];
  const created = await authorizationService.createCatalogPermissions(list, description);
  res.status(httpStatus.CREATED).json(new ApiResponse(httpStatus.CREATED, {
    permissions: created,
    count: created.length
  }, 'Catalog permissions created'));
});
const listCatalogPermissions = catchAsync(async (req, res) => {
  const {
    search,
    limit,
    offset
  } = req.query;
  const rows = await authorizationService.listCatalogPermissions({
    search,
    limit,
    offset
  });
  res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, {
    permissions: rows,
    count: rows.length
  }, 'Catalog permissions retrieved'));
});
const getCatalogPermission = catchAsync(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const row = await authorizationService.getCatalogPermissionById(id);
  if (!row) {
    return res.status(httpStatus.NOT_FOUND).json(new ApiResponse(httpStatus.NOT_FOUND, null, 'Permission not found', false));
  }
  res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, {
    permission: row
  }, 'Permission retrieved'));
});
const updateCatalogPermission = catchAsync(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const {
    permission_name,
    description
  } = req.body;
  const updates = {};
  if (permission_name !== undefined) updates.permission_name = permission_name;
  if (description !== undefined) updates.description = description;
  try {
    const row = await authorizationService.updateCatalogPermission(id, updates);
    if (!row) {
      return res.status(httpStatus.NOT_FOUND).json(new ApiResponse(httpStatus.NOT_FOUND, null, 'Permission not found', false));
    }
    res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, {
      permission: row
    }, 'Permission updated'));
  } catch (e) {
    if (e.message === 'No valid fields to update') {
      return res.status(httpStatus.BAD_REQUEST).json(new ApiResponse(httpStatus.BAD_REQUEST, null, e.message, false));
    }
    throw e;
  }
});
const deleteCatalogPermission = catchAsync(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const row = await authorizationService.deleteCatalogPermission(id);
  if (!row) {
    return res.status(httpStatus.NOT_FOUND).json(new ApiResponse(httpStatus.NOT_FOUND, null, 'Permission not found', false));
  }
  res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, {
    permission: row
  }, 'Permission deleted'));
});
const listRoleCatalogPermissions = catchAsync(async (req, res) => {
  const roleId = parseInt(req.params.roleId, 10);
  const data = await authorizationService.listCatalogPermissionsForRole(roleId);
  if (!data) {
    return res.status(httpStatus.NOT_FOUND).json(new ApiResponse(httpStatus.NOT_FOUND, null, 'Role not found', false));
  }
  res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, {
    role: data.role,
    permissions: data.permissions,
    count: data.permissions.length
  }, 'Role catalog permissions retrieved'));
});
const addRoleCatalogPermissions = catchAsync(async (req, res) => {
  const roleId = parseInt(req.params.roleId, 10);
  const {
    perm_ids: permIdsBody,
    permIds: permIdsCamel
  } = req.body;
  const permIds = permIdsBody ?? permIdsCamel;
  const result = await authorizationService.addCatalogPermissionsToRole(roleId, permIds);
  if (!result.ok && result.error === 'ROLE_NOT_FOUND') {
    return res.status(httpStatus.NOT_FOUND).json(new ApiResponse(httpStatus.NOT_FOUND, null, 'Role not found', false));
  }
  res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, result, 'Mappings added'));
});
const removeRoleCatalogPermission = catchAsync(async (req, res) => {
  const roleId = parseInt(req.params.roleId, 10);
  const permId = parseInt(req.params.permId, 10);
  const result = await authorizationService.removeCatalogPermissionFromRole(roleId, permId);
  if (!result.ok && result.error === 'ROLE_NOT_FOUND') {
    return res.status(httpStatus.NOT_FOUND).json(new ApiResponse(httpStatus.NOT_FOUND, null, 'Role not found', false));
  }
  res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, result, 'Mapping removed'));
});
const replaceRoleCatalogPermissions = catchAsync(async (req, res) => {
  const roleId = parseInt(req.params.roleId, 10);
  const {
    perm_ids: permIdsBody,
    permIds: permIdsCamel
  } = req.body;
  const permIds = permIdsBody ?? permIdsCamel ?? [];
  const result = await authorizationService.replaceCatalogPermissionsForRole(roleId, permIds);
  if (!result.ok && result.error === 'ROLE_NOT_FOUND') {
    return res.status(httpStatus.NOT_FOUND).json(new ApiResponse(httpStatus.NOT_FOUND, null, 'Role not found', false));
  }
  if (!result.ok && result.error === 'PERMISSION_NOT_FOUND') {
    return res.status(httpStatus.BAD_REQUEST).json(new ApiResponse(httpStatus.BAD_REQUEST, null, `Unknown permission id: ${result.permId}`, false));
  }
  res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, result, 'Role catalog permissions replaced'));
});
const listExternalUserRoles = catchAsync(async (req, res) => {
  const {
    externalUserId
  } = req.params;
  const rows = await authorizationService.listExternalUserRoles(externalUserId);
  res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, {
    externalUserId,
    roles: rows,
    count: rows.length
  }, 'External user roles retrieved'));
});
const getExternalUserProfile = catchAsync(async (req, res) => {
  const {
    externalUserId
  } = req.params;
  const profile = await authorizationService.getExternalUserProfile(externalUserId);
  res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, profile, 'External user profile retrieved'));
});
const syncExternalUserCatalogRoles = catchAsync(async (req, res) => {
  const {
    externalUserId
  } = req.params;
  const roleNames = req.body.role_names ?? req.body.roleNames ?? req.body.roles ?? req.body.iam_roles ?? [];
  const result = await authorizationService.syncExternalUserCatalogRoles(externalUserId, roleNames);
  if (!result.ok && result.error === 'EXTERNAL_USER_ID_REQUIRED') {
    return res.status(httpStatus.BAD_REQUEST).json(new ApiResponse(httpStatus.BAD_REQUEST, null, 'external_user_id is required', false));
  }
  res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, result, 'External user catalog roles synced'));
});
const getSsoUserProfile = catchAsync(async (req, res) => {
  const {
    ssoUserId
  } = req.params;
  const realm = req.query.realm;
  const profile = await authorizationService.getSsoUserProfile(ssoUserId, realm);
  if (profile?.error === 'SSO_USER_ID_AND_REALM_REQUIRED') {
    return res.status(httpStatus.BAD_REQUEST).json(new ApiResponse(httpStatus.BAD_REQUEST, null, 'sso_user_id and realm are required', false));
  }
  res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, profile, 'SSO user profile retrieved'));
});
const syncSsoUserCatalogRoles = catchAsync(async (req, res) => {
  const result = await authorizationService.syncSsoUserCatalogRoles({
    sso_user_id: req.body.sso_user_id ?? req.body.ssoUserId,
    realm: req.body.realm,
    keycloak_id: req.body.keycloak_id ?? req.body.keycloakId,
    username: req.body.username ?? req.body.user_name,
    role_names: req.body.role_names ?? req.body.roleNames ?? req.body.roles ?? []
  });
  if (!result.ok && result.error === 'SSO_USER_ID_AND_REALM_REQUIRED') {
    return res.status(httpStatus.BAD_REQUEST).json(new ApiResponse(httpStatus.BAD_REQUEST, null, 'sso_user_id and realm are required', false));
  }
  res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, result, 'SSO user catalog roles synced'));
});
const listSsoUserRoleMappings = catchAsync(async (req, res) => {
  const rows = await database.listSsoUserRoleMappings({
    sso_user_id: req.query.sso_user_id ?? req.query.ssoUserId,
    realm: req.query.realm,
    limit: req.query.limit,
    offset: req.query.offset
  });
  res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, {
    mappings: rows,
    count: rows.length
  }, 'SSO user role mappings retrieved'));
});
const assignExternalUserRole = catchAsync(async (req, res) => {
  const {
    externalUserId
  } = req.params;
  const roleIdRaw = req.body.role_id ?? req.body.roleId ?? req.body.role_name ?? req.body.roleName;
  const roleId = await authorizationService.resolveCatalogRoleId(roleIdRaw);
  if (roleId === null) {
    return res.status(httpStatus.BAD_REQUEST).json(new ApiResponse(httpStatus.BAD_REQUEST, null, 'role_id or role_name is invalid', false));
  }
  const result = await authorizationService.assignExternalUserRole(externalUserId, roleId);
  if (!result.ok && result.error === 'ROLE_NOT_FOUND') {
    return res.status(httpStatus.NOT_FOUND).json(new ApiResponse(httpStatus.NOT_FOUND, null, 'Role not found', false));
  }
  res.status(httpStatus.CREATED).json(new ApiResponse(httpStatus.CREATED, result, 'External user role assigned'));
});
const removeExternalUserRole = catchAsync(async (req, res) => {
  const {
    externalUserId,
    roleId
  } = req.params;
  const rid = parseInt(roleId, 10);
  const result = await authorizationService.removeExternalUserRole(externalUserId, rid);
  res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, result, 'External user role removed'));
});

// CRUD: external_user_role_mappings (id | external_user_id | role_id | created_at)
const createExternalUserRoleMapping = catchAsync(async (req, res) => {
  const externalUserId = req.body.external_user_id ?? req.body.user_id ?? req.body.externalUserId ?? req.body.userId;
  const roleIdRaw = req.body.role_id ?? req.body.roleId ?? req.body.role_name ?? req.body.roleName;
  if (externalUserId === undefined || externalUserId === null || String(externalUserId).trim() === '') {
    return res.status(httpStatus.BAD_REQUEST).json(new ApiResponse(httpStatus.BAD_REQUEST, null, 'external_user_id or user_id is required', false));
  }
  const roleId = await authorizationService.resolveCatalogRoleId(roleIdRaw);
  if (roleId === null) {
    return res.status(httpStatus.BAD_REQUEST).json(new ApiResponse(httpStatus.BAD_REQUEST, null, 'role_id or role_name is invalid', false));
  }
  const result = await authorizationService.createExternalUserRoleMappingRecord(String(externalUserId).trim(), roleId);
  if (!result.ok && result.error === 'ROLE_NOT_FOUND') {
    return res.status(httpStatus.NOT_FOUND).json(new ApiResponse(httpStatus.NOT_FOUND, null, 'Role not found', false));
  }
  if (!result.ok && result.code === 'DUPLICATE') {
    return res.status(httpStatus.CONFLICT).json(new ApiResponse(httpStatus.CONFLICT, null, result.error, false));
  }
  if (!result.ok && result.code === 'FK_VIOLATION') {
    return res.status(httpStatus.BAD_REQUEST).json(new ApiResponse(httpStatus.BAD_REQUEST, null, result.error, false));
  }
  res.status(httpStatus.CREATED).json(new ApiResponse(httpStatus.CREATED, {
    mapping: result.mapping
  }, 'External user role mapping created'));
});
const listExternalUserRoleMappings = catchAsync(async (req, res) => {
  const {
    external_user_id,
    user_id,
    role_id,
    limit,
    offset
  } = req.query;
  const externalUserId = external_user_id ?? user_id;
  const result = await authorizationService.listExternalUserRoleMappingRecords({
    external_user_id: externalUserId,
    role_id,
    limit,
    offset
  });
  res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, {
    mappings: result.mappings,
    count: result.count
  }, 'Mappings retrieved'));
});
const getExternalUserRoleMapping = catchAsync(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const result = await authorizationService.getExternalUserRoleMappingRecord(id);
  if (!result.ok) {
    return res.status(httpStatus.NOT_FOUND).json(new ApiResponse(httpStatus.NOT_FOUND, null, 'Mapping not found', false));
  }
  res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, {
    mapping: result.mapping
  }, 'Mapping retrieved'));
});
const updateExternalUserRoleMapping = catchAsync(async (req, res) => {
  console.log("req.params.role_id", req.params.role_id);
  if (req.params.role_id === 'admin' || req.params.role_id === 'user') {
    console.log("inside admin or user");
    const result = await authorizationService.createExternalUserRoleMappingRecord(String(req.body.user_id).trim(), req.body.role_id);
    console.log("result", result);
    return res.status(httpStatus.CREATED).json(new ApiResponse(httpStatus.CREATED, {
      mapping: result.mapping
    }, 'External user role mapping created'));
  }
  const currentRoleId = parseInt(req.params.role_id, 10);
  const result = await authorizationService.updateExternalUserRoleMappingByPathRole(currentRoleId, req.body);
  if (!result.ok && result.error === 'NOT_FOUND') {
    return res.status(httpStatus.NOT_FOUND).json(new ApiResponse(httpStatus.NOT_FOUND, null, 'Mapping not found for this user_id and role_id', false));
  }
  if (!result.ok && (result.error === 'USER_ID_REQUIRED' || result.error === 'NEW_ROLE_REQUIRED')) {
    return res.status(httpStatus.BAD_REQUEST).json(new ApiResponse(httpStatus.BAD_REQUEST, null, result.message || result.error, false));
  }
  if (!result.ok && result.error === 'INVALID_PATH_ROLE') {
    return res.status(httpStatus.BAD_REQUEST).json(new ApiResponse(httpStatus.BAD_REQUEST, null, 'role_id path param must be an integer', false));
  }
  if (!result.ok && result.error === 'ROLE_NOT_FOUND') {
    return res.status(httpStatus.NOT_FOUND).json(new ApiResponse(httpStatus.NOT_FOUND, null, 'New role not found', false));
  }
  if (!result.ok && result.code === 'DUPLICATE') {
    return res.status(httpStatus.CONFLICT).json(new ApiResponse(httpStatus.CONFLICT, null, result.error, false));
  }
  if (!result.ok && result.code === 'FK_VIOLATION') {
    return res.status(httpStatus.BAD_REQUEST).json(new ApiResponse(httpStatus.BAD_REQUEST, null, result.error, false));
  }
  res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, {
    mapping: result.mapping
  }, 'Mapping updated'));
});
const deleteExternalUserRoleMappingById = catchAsync(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const result = await authorizationService.deleteExternalUserRoleMappingRecord(id);
  if (!result.ok) {
    return res.status(httpStatus.NOT_FOUND).json(new ApiResponse(httpStatus.NOT_FOUND, null, 'Mapping not found', false));
  }
  res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, {
    deleted: result.deleted
  }, 'Mapping deleted'));
});
const deleteExternalUserRoleMappingByPair = catchAsync(async (req, res) => {
  const externalUserId = req.query.external_user_id ?? req.query.user_id;
  const roleId = parseInt(req.query.role_id ?? req.query.roleId, 10);
  if (externalUserId === undefined || externalUserId === null || String(externalUserId).trim() === '') {
    return res.status(httpStatus.BAD_REQUEST).json(new ApiResponse(httpStatus.BAD_REQUEST, null, 'Query external_user_id (or user_id) and role_id are required', false));
  }
  if (Number.isNaN(roleId)) {
    return res.status(httpStatus.BAD_REQUEST).json(new ApiResponse(httpStatus.BAD_REQUEST, null, 'Query role_id is required', false));
  }
  const result = await authorizationService.deleteExternalUserRoleMappingByPair(String(externalUserId).trim(), roleId);
  if (!result.ok) {
    return res.status(httpStatus.NOT_FOUND).json(new ApiResponse(httpStatus.NOT_FOUND, null, 'Mapping not found', false));
  }
  res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, {
    deleted: result.deleted
  }, 'Mapping deleted'));
});

// Role Management
const addRole = catchAsync(async (req, res) => {
  const {
    role,
    inheritedRole,
    product,
    status = 'active',
    description,
    permission_ids: permissionIdsSnake,
    perm_ids: permIdsSnake,
    permissionIds: permissionIdsCamel,
    permIds: permIdsCamel
  } = req.body;
  const rawPermField = permissionIdsSnake ?? permIdsSnake ?? permissionIdsCamel ?? permIdsCamel;
  if (rawPermField !== undefined && rawPermField !== null && !Array.isArray(rawPermField)) {
    return res.status(httpStatus.BAD_REQUEST).json(new ApiResponse(httpStatus.BAD_REQUEST, null, 'permission_ids must be an array of integers', false));
  }
  const catalogPermissionIds = rawPermField === undefined || rawPermField === null ? undefined : authorizationService.normalizeCatalogPermissionIds(rawPermField);

  // Convert product to array if it's a string
  let productArray = product;
  if (typeof product === 'string') {
    productArray = [product];
  } else if (Array.isArray(product)) {
    productArray = product;
  } else if (product === null || product === undefined) {
    productArray = null;
  }
  logger.info(`Adding role: ${role}${inheritedRole ? ` (inherits from ${inheritedRole})` : ''}${productArray ? ` (products: ${JSON.stringify(productArray)})` : ''} (status: ${status})`);
  const result = await authorizationService.addRole(role, inheritedRole, productArray, status, description, catalogPermissionIds);
  if (result.success) {
    const roleData = await authorizationService.getRole(role);
    res.status(httpStatus.CREATED).json(new ApiResponse(httpStatus.CREATED, {
      role: roleData,
      inheritedRole,
      product: productArray,
      status,
      description
    }, 'Role added successfully'));
  } else {
    const statusCode = result.code === 'ROLE_EXISTS' ? httpStatus.CONFLICT : result.code === 'PERMISSION_NOT_FOUND' ? httpStatus.BAD_REQUEST : httpStatus.BAD_REQUEST;
    res.status(statusCode).json(new ApiResponse(statusCode, null, result.error, false));
  }
});
const removeRole = catchAsync(async (req, res) => {
  const {
    role
  } = req.params;
  logger.info(`Removing role: ${role}`);
  const success = await authorizationService.removeRole(role);
  if (success) {
    res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, {
      role
    }, 'Role removed successfully'));
  } else {
    res.status(httpStatus.BAD_REQUEST).json(new ApiResponse(httpStatus.BAD_REQUEST, null, 'Failed to remove role', false));
  }
});
const getAllRoles = catchAsync(async (req, res) => {
  const {
    product,
    status
  } = req.query;
  const filters = {};
  if (product) {
    // Handle both comma-separated string and array
    if (typeof product === 'string') {
      filters.product = product.includes(',') ? product.split(',').map(p => p.trim()) : [product];
    } else if (Array.isArray(product)) {
      filters.product = product;
    }
  }
  if (status) filters.status = status;
  const roles = await authorizationService.getAllRoles(filters);
  res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, {
    roles,
    count: roles.length,
    filters
  }, 'Roles retrieved successfully'));
});
const dropdownRoles = catchAsync(async (req, res) => {
  const {
    product,
    status
  } = req.query;
  const filters = {};
  if (product) {
    // Handle both comma-separated string and array
    if (typeof product === 'string') {
      filters.product = product.includes(',') ? product.split(',').map(p => p.trim()) : [product];
    } else if (Array.isArray(product)) {
      filters.product = product;
    }
  }
  if (status) filters.status = status;
  const roles = await authorizationService.dropdownRoles(filters);
  res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, {
    roles,
    count: roles.length,
    filters
  }, 'Roles retrieved successfully'));
});
const getRole = catchAsync(async (req, res) => {
  const {
    role
  } = req.params;
  const roleData = await authorizationService.getRole(role);
  if (roleData) {
    res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, {
      role: roleData
    }, 'Role retrieved successfully'));
  } else {
    res.status(httpStatus.NOT_FOUND).json(new ApiResponse(httpStatus.NOT_FOUND, null, 'Role not found', false));
  }
});
const updateRole = catchAsync(async (req, res) => {
  const {
    role
  } = req.params;
  const {
    product,
    status,
    description,
    inheritedRole,
    permission_ids: permissionIdsSnake,
    perm_ids: permIdsSnake,
    permissionIds: permissionIdsCamel,
    permIds: permIdsCamel
  } = req.body;
  const rawPermField = permissionIdsSnake ?? permIdsSnake ?? permissionIdsCamel ?? permIdsCamel;
  if (rawPermField !== undefined && rawPermField !== null && !Array.isArray(rawPermField)) {
    return res.status(httpStatus.BAD_REQUEST).json(new ApiResponse(httpStatus.BAD_REQUEST, null, 'permission_ids must be an array of integers', false));
  }
  const catalogPermissionIds = rawPermField === undefined || rawPermField === null ? undefined : authorizationService.normalizeCatalogPermissionIds(rawPermField);

  // Convert product to array if it's a string
  let productArray = product;
  if (typeof product === 'string') {
    productArray = [product];
  } else if (Array.isArray(product)) {
    productArray = product;
  } else if (product === null || product === undefined) {
    productArray = product; // Keep as is for null/undefined
  }
  logger.info(`Updating role: ${role} with products: ${JSON.stringify(productArray)}, status: ${status}, inheritedRole: ${inheritedRole}`);
  const updates = {};
  if (product !== undefined) updates.product = productArray;
  if (status !== undefined) updates.status = status;
  if (description !== undefined) updates.description = description;
  if (inheritedRole !== undefined) updates.inheritedRole = inheritedRole;
  if (catalogPermissionIds !== undefined) updates.permission_ids = catalogPermissionIds;
  const success = await authorizationService.updateRole(role, updates);
  if (success) {
    const roleData = await authorizationService.getRole(role);
    res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, {
      role: roleData,
      updates: req.body
    }, 'Role updated successfully'));
  } else {
    res.status(httpStatus.BAD_REQUEST).json(new ApiResponse(httpStatus.BAD_REQUEST, null, 'Failed to update role', false));
  }
});
const activateRole = catchAsync(async (req, res) => {
  const {
    role
  } = req.params;
  logger.info(`Activating role: ${role}`);
  const success = await authorizationService.activateRole(role);
  if (success) {
    res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, {
      role,
      status: 'active'
    }, 'Role activated successfully'));
  } else {
    res.status(httpStatus.BAD_REQUEST).json(new ApiResponse(httpStatus.BAD_REQUEST, null, 'Failed to activate role', false));
  }
});
const deactivateRole = catchAsync(async (req, res) => {
  const {
    role
  } = req.params;
  logger.info(`Deactivating role: ${role}`);
  const success = await authorizationService.deactivateRole(role);
  if (success) {
    res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, {
      role,
      status: 'inactive'
    }, 'Role deactivated successfully'));
  } else {
    res.status(httpStatus.BAD_REQUEST).json(new ApiResponse(httpStatus.BAD_REQUEST, null, 'Failed to deactivate role', false));
  }
});

// User Role Assignment
const assignUserRole = catchAsync(async (req, res) => {
  const {
    userId
  } = req.params;
  const {
    role
  } = req.body;
  logger.info(`Assigning role ${role} to user ${userId}`);
  const success = await authorizationService.assignUserRole(userId, role);
  if (success) {
    res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, {
      userId,
      role
    }, 'Role assigned to user successfully'));
  } else {
    res.status(httpStatus.BAD_REQUEST).json(new ApiResponse(httpStatus.BAD_REQUEST, null, 'Failed to assign role to user', false));
  }
});
const removeUserRole = catchAsync(async (req, res) => {
  const {
    userId,
    role
  } = req.params;
  logger.info(`Removing role ${role} from user ${userId}`);
  const success = await authorizationService.removeUserRole(userId, role);
  if (success) {
    res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, {
      userId,
      role
    }, 'Role removed from user successfully'));
  } else {
    res.status(httpStatus.BAD_REQUEST).json(new ApiResponse(httpStatus.BAD_REQUEST, null, 'Failed to remove role from user', false));
  }
});
const getUserRoles = catchAsync(async (req, res) => {
  const {
    userId
  } = req.params;
  const roles = await authorizationService.getUserRoles(userId);
  res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, {
    userId,
    roles,
    count: roles.length
  }, 'User roles retrieved successfully'));
});

// Permission Management
const addPermission = catchAsync(async (req, res) => {
  const {
    subject,
    object,
    action,
    effect = 'allow'
  } = req.body;
  logger.info(`Adding permission: ${subject} -> ${object} -> ${action} (${effect})`);
  const success = await authorizationService.addPermission(subject, object, action, effect);
  if (success) {
    res.status(httpStatus.CREATED).json(new ApiResponse(httpStatus.CREATED, {
      subject,
      object,
      action,
      effect
    }, 'Permission added successfully'));
  } else {
    res.status(httpStatus.BAD_REQUEST).json(new ApiResponse(httpStatus.BAD_REQUEST, null, 'Failed to add permission', false));
  }
});
const removePermission = catchAsync(async (req, res) => {
  const {
    subject,
    object,
    action
  } = req.body;
  logger.info(`Removing permission: ${subject} -> ${object} -> ${action}`);
  const success = await authorizationService.removePermission(subject, object, action);
  if (success) {
    res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, {
      subject,
      object,
      action
    }, 'Permission removed successfully'));
  } else {
    res.status(httpStatus.BAD_REQUEST).json(new ApiResponse(httpStatus.BAD_REQUEST, null, 'Failed to remove permission', false));
  }
});
const getRolePermissions = catchAsync(async (req, res) => {
  const {
    role
  } = req.params;
  const permissions = await authorizationService.getPermissionsForRole(role);
  res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, {
    role,
    permissions,
    count: permissions.length
  }, 'Role permissions retrieved successfully'));
});
const getAllPolicies = catchAsync(async (req, res) => {
  const policies = await authorizationService.getAllPolicies();
  res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, policies, 'All policies retrieved successfully'));
});
module.exports = {
  createCatalogPermissions,
  listCatalogPermissions,
  getCatalogPermission,
  updateCatalogPermission,
  deleteCatalogPermission,
  listRoleCatalogPermissions,
  addRoleCatalogPermissions,
  removeRoleCatalogPermission,
  replaceRoleCatalogPermissions,
  listExternalUserRoles,
  getExternalUserProfile,
  syncExternalUserCatalogRoles,
  getSsoUserProfile,
  syncSsoUserCatalogRoles,
  listSsoUserRoleMappings,
  assignExternalUserRole,
  removeExternalUserRole,
  createExternalUserRoleMapping,
  listExternalUserRoleMappings,
  getExternalUserRoleMapping,
  updateExternalUserRoleMapping,
  deleteExternalUserRoleMappingById,
  deleteExternalUserRoleMappingByPair,
  addRole,
  removeRole,
  getAllRoles,
  dropdownRoles,
  getRole,
  updateRole,
  activateRole,
  deactivateRole,
  assignUserRole,
  removeUserRole,
  getUserRoles,
  addPermission,
  removePermission,
  getRolePermissions,
  getAllPolicies
};

/***/ },

/***/ 571
(module, __unused_webpack_exports, __webpack_require__) {

/* module decorator */ module = __webpack_require__.nmd(module);


const express = __webpack_require__(252);
const cors = __webpack_require__(577);
const helmet = __webpack_require__(525);
const compression = __webpack_require__(174);
const rateLimit = __webpack_require__(763);
const morgan = __webpack_require__(96);
const https = __webpack_require__(692);
const http = __webpack_require__(611);
const fs = __webpack_require__(896);

// Load environment variables directly from .env
(__webpack_require__(818).config)();
const logger = __webpack_require__(893);
const database = __webpack_require__(457);
const authorizationService = __webpack_require__(734);
const routes = __webpack_require__(838);
const {
  errorConverter,
  errorHandler
} = __webpack_require__(236);
const app = express();
app.disable("x-powered-by");

// Security middleware
app.use(helmet({
  contentSecurityPolicy: false,
  // Disable for development
  crossOriginEmbedderPolicy: false,
  xXssProtection: false
}));

// CORS configuration
// const allowedOrigins = process.env.ALLOWED_ORIGINS ? 
//   process.env.ALLOWED_ORIGINS.split(',') : 
//   ['http://localhost:3000', 'http://localhost:3001', 'http://localhost:3002', 'http://192.168.0.26:9000'];

// app.use(cors({
//   origin: allowedOrigins,
//   credentials: true,
//   methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS' , 'PATCH'],
//   allowedHeaders: ['Content-Type', 'Authorization']
// }));

// Rate limiting
const rateLimitWindowMs = parseInt(process.env.RATE_LIMIT_WINDOW_MS, 10) || 900000; // 15 minutes
const rateLimitMaxRequests = parseInt(process.env.RATE_LIMIT_MAX_REQUESTS, 10) || 100;
const limiter = rateLimit({
  windowMs: rateLimitWindowMs,
  max: rateLimitMaxRequests,
  message: {
    error: 'Too many requests from this IP',
    retryAfter: Math.ceil(rateLimitWindowMs / 1000)
  },
  standardHeaders: true,
  legacyHeaders: false
});
app.use(limiter);

// Body parsing middleware
app.use(express.json({
  limit: '10mb'
}));
app.use(express.urlencoded({
  extended: true,
  limit: '10mb'
}));
app.use(compression());

// Logging middleware
const nodeEnv = "production" || 0;
if (nodeEnv !== 'test') {
  app.use(morgan('combined', {
    stream: {
      write: message => logger.info(message.trim())
    }
  }));
}

// Routes
app.use('/api/v1', routes);

// Health check endpoint
app.get('/health', (req, res) => {
  const healthData = {
    service: 'RBAC/ABAC Authorization Service',
    status: 'OK',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: nodeEnv,
    version: '1.0.0',
    checks: {
      database: 'connected',
      authorization: authorizationService.isHealthy() ? 'healthy' : 'unhealthy',
      memory: {
        used: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
        total: Math.round(process.memoryUsage().heapTotal / 1024 / 1024),
        unit: 'MB'
      }
    }
  };
  const statusCode = authorizationService.isHealthy() ? 200 : 503;
  res.status(statusCode).json(healthData);
});

// API documentation endpoint
app.get('/api/docs', (req, res) => {
  res.json({
    service: 'RBAC/ABAC Authorization Service API',
    version: '1.0.0',
    documentation: {
      endpoints: {
        'POST /api/v1/auth/check': 'Check single authorization',
        'POST /api/v1/auth/check-bulk': 'Check multiple authorizations',
        'GET /api/v1/auth/permissions/:userId': 'Get user permissions',
        'GET /api/v1/auth/stats': 'Get system statistics',
        'POST /api/v1/auth/cache/clear': 'Clear authorization cache',
        'GET /api/v1/rbac/roles': 'Get all roles',
        'POST /api/v1/rbac/roles': 'Add new role',
        'DELETE /api/v1/rbac/roles/:role': 'Remove role',
        'GET /api/v1/rbac/users/:userId/roles': 'Get user roles',
        'POST /api/v1/rbac/users/:userId/roles': 'Assign role to user',
        'DELETE /api/v1/rbac/users/:userId/roles/:role': 'Remove role from user',
        'GET /api/v1/rbac/catalog/permissions': 'List catalog permission definitions',
        'POST /api/v1/rbac/catalog/permissions': 'Create catalog permission(s)',
        'GET /api/v1/rbac/catalog/permissions/:id': 'Get catalog permission by id',
        'PATCH /api/v1/rbac/catalog/permissions/:id': 'Update catalog permission',
        'DELETE /api/v1/rbac/catalog/permissions/:id': 'Delete catalog permission',
        'GET /api/v1/rbac/catalog/roles/:roleId/permissions': 'List catalog permissions mapped to role id',
        'POST /api/v1/rbac/catalog/roles/:roleId/permissions': 'Add perm_ids to role',
        'PUT /api/v1/rbac/catalog/roles/:roleId/permissions': 'Replace all catalog perm mappings for role',
        'DELETE /api/v1/rbac/catalog/roles/:roleId/permissions/:permId': 'Remove one catalog perm from role',
        'GET /api/v1/rbac/catalog/external-users/:externalUserId/profile': 'Full profile: roles, products, catalog permissions, Casbin roles/policies',
        'POST /api/v1/rbac/catalog/external-users/:externalUserId/sync-roles': 'Sync IAM role names (tbiam-*) into catalog mappings (body: role_names)',
        'GET /api/v1/rbac/catalog/external-users/:externalUserId/roles': 'List roles mapped to external user id',
        'POST /api/v1/rbac/catalog/external-users/:externalUserId/roles': 'Map external user id to role_id',
        'DELETE /api/v1/rbac/catalog/external-users/:externalUserId/roles/:roleId': 'Remove external user to role mapping',
        'POST /api/v1/rbac/catalog/external-user-role-mappings': 'Create mapping (body: external_user_id or user_id, role_id)',
        'GET /api/v1/rbac/catalog/external-user-role-mappings': 'List mappings (query: external_user_id or user_id, role_id, limit, offset)',
        'GET /api/v1/rbac/catalog/external-user-role-mappings/:id': 'Get mapping by id',
        'PATCH /api/v1/rbac/catalog/external-user-role-mappings/role/:role_id': 'Change user role: path = current role_id; body user_id + role_id (new)',
        'DELETE /api/v1/rbac/catalog/external-user-role-mappings/:id': 'Delete mapping by id',
        'DELETE /api/v1/rbac/catalog/external-user-role-mappings?external_user_id=&role_id=': 'Delete mapping by external user + role',
        'GET /api/v1/rbac/roles/:role/permissions': 'Get role permissions',
        'POST /api/v1/rbac/permissions': 'Add permission',
        'DELETE /api/v1/rbac/permissions': 'Remove permission',
        'GET /api/v1/rbac/policies': 'Get all policies'
      },
      examples: {
        'Authorization Check': {
          method: 'POST',
          url: '/api/v1/auth/check',
          body: {
            subject: 'user123',
            object: '/api/v1/users',
            action: 'GET',
            type: 'rbac'
          }
        },
        'Assign Role': {
          method: 'POST',
          url: '/api/v1/rbac/users/123/roles',
          body: {
            role: 'admin'
          }
        }
      }
    }
  });
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({
    error: 'Endpoint not found',
    method: req.method,
    path: req.originalUrl,
    timestamp: new Date().toISOString(),
    availableEndpoints: '/api/docs'
  });
});

// Error handling middleware
app.use(errorConverter);
app.use(errorHandler);

// Initialize service and start server
async function startServer() {
  try {
    const port = parseInt(process.env.PORT, 10) || 8081;
    const nodeEnv = "production" || 0;
    const dbHost = process.env.DB_HOST || 'localhost';
    const dbPort = parseInt(process.env.DB_PORT, 10) || 5432;
    logger.info('🚀 Starting RBAC/ABAC Authorization Service...');

    // Initialize database
    logger.info('📊 Initializing database connection...');
    await database.initialize();

    // Initialize authorization service
    logger.info('🔐 Initializing authorization service...');
    await authorizationService.initialize();

    // Create HTTPS or HTTP server
    let server;
    if (process.env.HTTPS_KEY && process.env.HTTPS_CERT) {
      try {
        const options = {
          key: fs.readFileSync(process.env.HTTPS_KEY),
          cert: fs.readFileSync(process.env.HTTPS_CERT)
        };
        server = https.createServer(options, app);
        logger.info('HTTPS server initialized');
      } catch (error) {
        logger.error('Failed to initialize HTTPS server:', error);
        process.exit(1); // Exit if HTTPS setup fails
      }
    } else {
      logger.warn('HTTPS_KEY or HTTPS_CERT not defined. Falling back to HTTP');
      server = http.createServer(app);
    }

    // Start server
    server.listen(port, () => {
      const protocol = server instanceof https.Server ? 'HTTPS' : 'HTTP';
      logger.info(`🚀 Authorization Service running on ${protocol} at port ${port}`);
      logger.info(`📊 Environment: ${nodeEnv}`);
      logger.info(`🔒 Security: Helmet enabled`);
      logger.info(`⚡ Rate limiting: ${rateLimitMaxRequests} requests per ${rateLimitWindowMs}ms`);
      logger.info(`💾 Database: PostgreSQL at ${dbHost}:${dbPort}`);
      logger.info(`📝 Health check: ${protocol.toLowerCase()}://localhost:${port}/health`);
      logger.info(`📚 API docs: ${protocol.toLowerCase()}://localhost:${port}/api/docs`);
    });

    // Graceful shutdown
    const gracefulShutdown = signal => {
      logger.info(`${signal} received. Shutting down gracefully...`);
      server.close(async () => {
        try {
          // Close database connections
          await database.close();
          logger.info('Database connections closed');
          logger.info('Process terminated gracefully');
          process.exit(0);
        } catch (error) {
          logger.error('Error during shutdown:', error);
          process.exit(1);
        }
      });
    };
    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));

    // Handle uncaught exceptions
    process.on('uncaughtException', error => {
      logger.error('Uncaught Exception:', error);
      process.exit(1);
    });
    process.on('unhandledRejection', (reason, promise) => {
      logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
      process.exit(1);
    });
    return server;
  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
}

// Start the server if this file is run directly
if (__webpack_require__.c[__webpack_require__.s] === module) {
  startServer();
}
module.exports = app;

/***/ },

/***/ 396
(module, __unused_webpack_exports, __webpack_require__) {



function ownKeys(e, r) { var t = Object.keys(e); if (Object.getOwnPropertySymbols) { var o = Object.getOwnPropertySymbols(e); r && (o = o.filter(function (r) { return Object.getOwnPropertyDescriptor(e, r).enumerable; })), t.push.apply(t, o); } return t; }
function _objectSpread(e) { for (var r = 1; r < arguments.length; r++) { var t = null != arguments[r] ? arguments[r] : {}; r % 2 ? ownKeys(Object(t), !0).forEach(function (r) { _defineProperty(e, r, t[r]); }) : Object.getOwnPropertyDescriptors ? Object.defineProperties(e, Object.getOwnPropertyDescriptors(t)) : ownKeys(Object(t)).forEach(function (r) { Object.defineProperty(e, r, Object.getOwnPropertyDescriptor(t, r)); }); } return e; }
function _defineProperty(e, r, t) { return (r = _toPropertyKey(r)) in e ? Object.defineProperty(e, r, { value: t, enumerable: !0, configurable: !0, writable: !0 }) : e[r] = t, e; }
function _toPropertyKey(t) { var i = _toPrimitive(t, "string"); return "symbol" == typeof i ? i : i + ""; }
function _toPrimitive(t, r) { if ("object" != typeof t || !t) return t; var e = t[Symbol.toPrimitive]; if (void 0 !== e) { var i = e.call(t, r || "default"); if ("object" != typeof i) return i; throw new TypeError("@@toPrimitive must return a primitive value."); } return ("string" === r ? String : Number)(t); }
const jwt = __webpack_require__(829);
const httpStatus = __webpack_require__(773);
const ApiError = __webpack_require__(979);
const logger = __webpack_require__(893);
(__webpack_require__(818).config)();
const getJwtSecret = () => process.env.JWT_SECRET || process.env.JWT_ACCESS_SECRET || 'supersecretkey';
const getJwtAlgorithm = () => process.env.JWT_ALGORITHM || 'HS256';

/**
 * Resolve bearer / Cybersio access token from common client shapes.
 */
const extractAccessToken = req => {
  const authHeader = req.headers.authorization;
  if (authHeader && String(authHeader).startsWith('Bearer ')) {
    const fromBearer = String(authHeader).substring(7).trim();
    if (fromBearer) return fromBearer;
  }
  const headerToken = req.headers.access_token || req.headers['access-token'] || req.headers['x-access-token'];
  if (headerToken && String(headerToken).trim()) {
    return String(headerToken).trim();
  }
  const queryToken = req.query?.access_token || req.query?.token;
  if (queryToken && String(queryToken).trim()) {
    return String(queryToken).trim();
  }
  const bodyToken = req.body?.access_token || req.body?.accessToken;
  if (bodyToken && String(bodyToken).trim()) {
    return String(bodyToken).trim();
  }
  return null;
};
const attachUserFromDecoded = (req, decoded) => {
  const accountType = decoded.account_type === 'sso' || decoded.auth_provider === 'keycloak' ? 'sso' : 'local';
  const userId = accountType === 'sso' ? decoded.sso_user_id || decoded.user_id : decoded.user_id || decoded.admin_id;
  req.user = _objectSpread(_objectSpread({}, decoded), {}, {
    userId,
    accountType,
    sessionId: decoded.session_id,
    jwtId: decoded.jwt_id,
    roles: Array.isArray(decoded.roles) ? decoded.roles : decoded.roles ? [decoded.roles] : [],
    groups: Array.isArray(decoded.groups) ? decoded.groups : decoded.groups ? [decoded.groups] : []
  });
};
const verifyAccessTokenString = token => {
  const jwtSecret = getJwtSecret();
  const jwtAlgorithm = getJwtAlgorithm();
  return jwt.verify(token, jwtSecret, {
    algorithms: [jwtAlgorithm]
  });
};

/**
 * Paths the API gateway (or LDAP sync) calls without a user JWT.
 * User-facing RBAC UI must send Authorization Bearer or access_token header.
 */
const RBAC_AUTH_SKIP_RULES = [{
  methods: ['POST'],
  pattern: /^\/catalog\/external-users\/[^/]+\/sync-roles\/?$/
}, {
  methods: ['POST'],
  pattern: /^\/catalog\/sso-user-role-mappings\/sync\/?$/
}, {
  methods: ['GET'],
  pattern: /^\/catalog\/external-users\/[^/]+\/profile\/?$/
}, {
  methods: ['GET'],
  pattern: /^\/catalog\/sso-users\/[^/]+\/profile\/?$/
}, {
  methods: ['GET'],
  pattern: /^\/catalog\/external-user-role-mappings\/?$/
}, {
  methods: ['POST'],
  pattern: /^\/catalog\/external-user-role-mappings\/?$/
}, {
  methods: ['PATCH'],
  pattern: /^\/catalog\/external-user-role-mappings\/role\/[^/]+\/?$/
}, {
  methods: ['GET'],
  pattern: /^\/catalog\/permissions\/?$/
}, {
  methods: ['GET'],
  pattern: /^\/catalog\/roles\/\d+\/permissions\/?$/
}, {
  methods: ['GET'],
  pattern: /^\/roles\/?$/
}];
const shouldSkipRbacAuth = req => {
  const path = req.path || '';
  const method = String(req.method || 'GET').toUpperCase();
  return RBAC_AUTH_SKIP_RULES.some(rule => rule.methods.includes(method) && rule.pattern.test(path));
};
const verifyToken = (req, res, next) => {
  const token = extractAccessToken(req);
  if (!token) {
    return next(new ApiError(httpStatus.UNAUTHORIZED, 'Access token required'));
  }
  try {
    const decoded = verifyAccessTokenString(token);
    attachUserFromDecoded(req, decoded);
    next();
  } catch (error) {
    logger.error('Token verification failed:', error);
    if (error.name === 'TokenExpiredError') {
      return next(new ApiError(httpStatus.UNAUTHORIZED, 'Token expired'));
    }
    if (error.name === 'JsonWebTokenError') {
      return next(new ApiError(httpStatus.UNAUTHORIZED, 'Invalid token'));
    }
    return next(new ApiError(httpStatus.UNAUTHORIZED, 'Token verification failed'));
  }
};
const rbacRouterAuth = (req, res, next) => {
  if (shouldSkipRbacAuth(req)) {
    return next();
  }
  return verifyToken(req, res, next);
};
const optionalAuth = (req, res, next) => {
  const token = extractAccessToken(req);
  if (!token) {
    req.user = null;
    return next();
  }
  try {
    const decoded = verifyAccessTokenString(token);
    attachUserFromDecoded(req, decoded);
  } catch (error) {
    req.user = null;
  }
  next();
};
module.exports = {
  extractAccessToken,
  getJwtSecret,
  verifyToken,
  rbacRouterAuth,
  optionalAuth,
  shouldSkipRbacAuth
};

/***/ },

/***/ 236
(module, __unused_webpack_exports, __webpack_require__) {



function ownKeys(e, r) { var t = Object.keys(e); if (Object.getOwnPropertySymbols) { var o = Object.getOwnPropertySymbols(e); r && (o = o.filter(function (r) { return Object.getOwnPropertyDescriptor(e, r).enumerable; })), t.push.apply(t, o); } return t; }
function _objectSpread(e) { for (var r = 1; r < arguments.length; r++) { var t = null != arguments[r] ? arguments[r] : {}; r % 2 ? ownKeys(Object(t), !0).forEach(function (r) { _defineProperty(e, r, t[r]); }) : Object.getOwnPropertyDescriptors ? Object.defineProperties(e, Object.getOwnPropertyDescriptors(t)) : ownKeys(Object(t)).forEach(function (r) { Object.defineProperty(e, r, Object.getOwnPropertyDescriptor(t, r)); }); } return e; }
function _defineProperty(e, r, t) { return (r = _toPropertyKey(r)) in e ? Object.defineProperty(e, r, { value: t, enumerable: !0, configurable: !0, writable: !0 }) : e[r] = t, e; }
function _toPropertyKey(t) { var i = _toPrimitive(t, "string"); return "symbol" == typeof i ? i : i + ""; }
function _toPrimitive(t, r) { if ("object" != typeof t || !t) return t; var e = t[Symbol.toPrimitive]; if (void 0 !== e) { var i = e.call(t, r || "default"); if ("object" != typeof i) return i; throw new TypeError("@@toPrimitive must return a primitive value."); } return ("string" === r ? String : Number)(t); }
const httpStatus = __webpack_require__(773);
const logger = __webpack_require__(893);
const ApiError = __webpack_require__(979);

// Load environment variables directly from .env
(__webpack_require__(818).config)();
const errorConverter = (err, req, res, next) => {
  let error = err;
  if (!(error instanceof ApiError)) {
    const statusCode = error.statusCode || httpStatus.INTERNAL_SERVER_ERROR;
    const message = error.message || httpStatus[statusCode];
    error = new ApiError(statusCode, message, false, err.stack);
  }
  next(error);
};
const errorHandler = (err, req, res, next) => {
  let {
    statusCode,
    message
  } = err;
  const nodeEnv = "production" || 0;
  if (nodeEnv === 'production' && !err.isOperational) {
    statusCode = httpStatus.INTERNAL_SERVER_ERROR;
    message = httpStatus[httpStatus.INTERNAL_SERVER_ERROR];
  }
  res.locals.errorMessage = err.message;
  const response = _objectSpread(_objectSpread({
    code: statusCode,
    message,
    timestamp: new Date().toISOString(),
    path: req.originalUrl,
    method: req.method
  }, nodeEnv === 'development' && {
    stack: err.stack
  }), err.errors && {
    errors: err.errors
  });
  if (nodeEnv === 'development') {
    logger.error(err);
  }
  res.status(statusCode).json(response);
};
module.exports = {
  errorConverter,
  errorHandler
};

/***/ },

/***/ 544
(module, __unused_webpack_exports, __webpack_require__) {



const {
  validationResult
} = __webpack_require__(975);
const httpStatus = __webpack_require__(773);
const ApiError = __webpack_require__(979);
const validate = validations => {
  return async (req, res, next) => {
    // Run validations
    await Promise.all(validations.map(validation => validation.run(req)));
    const errors = validationResult(req);
    if (errors.isEmpty()) {
      return next();
    }
    const errorMessages = errors.array().map(error => ({
      field: error.param,
      message: error.msg,
      value: error.value
    }));
    const error = new ApiError(httpStatus.BAD_REQUEST, 'Validation Error');
    error.errors = errorMessages;
    return next(error);
  };
};
module.exports = validate;

/***/ },

/***/ 596
(module, __unused_webpack_exports, __webpack_require__) {



const express = __webpack_require__(252);
const {
  body,
  param
} = __webpack_require__(975);
const authController = __webpack_require__(906);
const validate = __webpack_require__(544);
const {
  verifyToken
} = __webpack_require__(396);
const router = express.Router();

// Authorization check endpoint
router.post('/check', validate([body('subject').notEmpty().withMessage('Subject is required'), body('object').notEmpty().withMessage('Object is required'), body('action').notEmpty().withMessage('Action is required'), body('type').optional().isIn(['rbac', 'abac']).withMessage('Type must be rbac or abac'), body('environment').optional().isObject().withMessage('Environment must be an object')]), authController.checkAuthorization);

// Bulk authorization check
router.post('/check-bulk', validate([body('requests').isArray({
  min: 1
}).withMessage('Requests must be a non-empty array'), body('requests.*.subject').notEmpty().withMessage('Subject is required for each request'), body('requests.*.object').notEmpty().withMessage('Object is required for each request'), body('requests.*.action').notEmpty().withMessage('Action is required for each request'), body('requests.*.type').optional().isIn(['rbac', 'abac']).withMessage('Type must be rbac or abac'), body('requests.*.environment').optional().isObject().withMessage('Environment must be an object')]), authController.checkBulkAuthorization);

// Get user permissions
router.get('/permissions/:userId', validate([param('userId').notEmpty().withMessage('User ID is required')]), verifyToken, authController.getUserPermissions);

// System statistics
router.get('/stats', verifyToken, authController.getSystemStats);

// Clear cache (admin only)
router.post('/cache/clear', verifyToken, authController.clearCache);

// Get audit logs
router.get('/audit-logs', verifyToken, authController.getAuditLogs);
module.exports = router;

/***/ },

/***/ 838
(module, __unused_webpack_exports, __webpack_require__) {



const express = __webpack_require__(252);
const authRoutes = __webpack_require__(596);
const rbacRoutes = __webpack_require__(600);
const router = express.Router();

// Default route
router.get('/', (req, res) => {
  res.json({
    service: 'RBAC/ABAC Authorization Service',
    version: '1.0.0',
    status: 'running',
    timestamp: new Date().toISOString(),
    endpoints: {
      auth: '/api/v1/auth',
      rbac: '/api/v1/rbac',
      health: '/health',
      docs: '/api/docs'
    }
  });
});

// Route handlers
router.use('/auth', authRoutes);
router.use('/rbac', rbacRoutes);
module.exports = router;

/***/ },

/***/ 600
(module, __unused_webpack_exports, __webpack_require__) {



const express = __webpack_require__(252);
const {
  body,
  param,
  query
} = __webpack_require__(975);
const rbacController = __webpack_require__(107);
const validate = __webpack_require__(544);
const {
  rbacRouterAuth
} = __webpack_require__(396);
const router = express.Router();
router.use(rbacRouterAuth);

// Catalog: SQL-backed permission definitions, role↔perm mappings, external user↔role
router.post('/catalog/permissions', validate([body().custom((_, {
  req
}) => {
  if (req.body.permission_name === undefined && req.body.permission_names === undefined) {
    throw new Error('permission_name or permission_names is required');
  }
  return true;
}), body('permission_name').optional(), body('permission_names').optional().isArray(), body('description').optional().isString()]), rbacController.createCatalogPermissions);
router.get('/catalog/permissions', validate([query('search').optional().isString(), query('limit').optional().isInt({
  min: 1,
  max: 500
}), query('offset').optional().isInt({
  min: 0
})]), rbacController.listCatalogPermissions);
router.get('/catalog/permissions/:id', validate([param('id').isInt().withMessage('id must be an integer')]), rbacController.getCatalogPermission);
router.patch('/catalog/permissions/:id', validate([param('id').isInt().withMessage('id must be an integer'), body('permission_name').optional().isString().isLength({
  min: 1,
  max: 255
}), body('description').optional()]), rbacController.updateCatalogPermission);
router.delete('/catalog/permissions/:id', validate([param('id').isInt().withMessage('id must be an integer')]), rbacController.deleteCatalogPermission);
router.get('/catalog/roles/:roleId/permissions', validate([param('roleId').isInt().withMessage('roleId must be an integer')]), rbacController.listRoleCatalogPermissions);
router.post('/catalog/roles/:roleId/permissions', validate([param('roleId').isInt().withMessage('roleId must be an integer'), body().custom((_, {
  req
}) => {
  const p = req.body.perm_ids ?? req.body.permIds;
  if (!Array.isArray(p)) throw new Error('perm_ids (array) is required');
  return true;
}), body('perm_ids').optional().isArray(), body('permIds').optional().isArray()]), rbacController.addRoleCatalogPermissions);
router.put('/catalog/roles/:roleId/permissions', validate([param('roleId').isInt().withMessage('roleId must be an integer'), body('perm_ids').optional().isArray(), body('permIds').optional().isArray()]), rbacController.replaceRoleCatalogPermissions);
router.delete('/catalog/roles/:roleId/permissions/:permId', validate([param('roleId').isInt().withMessage('roleId must be an integer'), param('permId').isInt().withMessage('permId must be an integer')]), rbacController.removeRoleCatalogPermission);

// CRUD: external_user_role_mappings
router.delete('/catalog/external-user-role-mappings', validate([query('role_id').optional().isInt(), query('roleId').optional().isInt(), query().custom((_, {
  req
}) => {
  const ext = req.query.external_user_id ?? req.query.user_id;
  const rid = req.query.role_id ?? req.query.roleId;
  if (ext === undefined || ext === null || String(ext).trim() === '') {
    throw new Error('external_user_id or user_id query param is required');
  }
  if (rid === undefined || rid === null || String(rid).trim() === '') {
    throw new Error('role_id query param is required');
  }
  return true;
})]), rbacController.deleteExternalUserRoleMappingByPair);
router.post('/catalog/external-user-role-mappings', validate([body().custom((_, {
  req
}) => {
  const ext = req.body.external_user_id ?? req.body.user_id ?? req.body.externalUserId ?? req.body.userId;
  if (ext === undefined || ext === null || String(ext).trim() === '') {
    throw new Error('external_user_id or user_id is required');
  }
  const roleRef = req.body.role_id ?? req.body.roleId ?? req.body.role_name ?? req.body.roleName;
  if (roleRef === undefined || roleRef === null || String(roleRef).trim() === '') {
    throw new Error('role_id or role_name is required');
  }
  return true;
}), body('external_user_id').optional(), body('user_id').optional(), body('role_id').optional(), body('roleId').optional(), body('role_name').optional().isString(), body('roleName').optional().isString()]), rbacController.createExternalUserRoleMapping);
router.get('/catalog/external-user-role-mappings', validate([query('external_user_id').optional().isString(), query('user_id').optional().isString(), query('role_id').optional().isInt(), query('limit').optional().isInt({
  min: 1,
  max: 500
}), query('offset').optional().isInt({
  min: 0
})]), rbacController.listExternalUserRoleMappings);
router.patch('/catalog/external-user-role-mappings/role/:role_id', rbacController.updateExternalUserRoleMapping);
router.get('/catalog/external-user-role-mappings/:id', validate([param('id').isInt().withMessage('id must be an integer')]), rbacController.getExternalUserRoleMapping);
router.delete('/catalog/external-user-role-mappings/:id', validate([param('id').isInt().withMessage('id must be an integer')]), rbacController.deleteExternalUserRoleMappingById);
router.get('/catalog/external-users/:externalUserId/profile', validate([param('externalUserId').notEmpty().isLength({
  max: 512
})]), rbacController.getExternalUserProfile);
router.post('/catalog/external-users/:externalUserId/sync-roles', validate([param('externalUserId').notEmpty().isLength({
  max: 512
}), body('role_names').optional().isArray(), body('roleNames').optional().isArray(), body('roles').optional().isArray(), body('iam_roles').optional().isArray()]), rbacController.syncExternalUserCatalogRoles);
router.get('/catalog/sso-users/:ssoUserId/profile', validate([param('ssoUserId').notEmpty().isLength({
  max: 512
}), query('realm').notEmpty().withMessage('realm query param is required')]), rbacController.getSsoUserProfile);
router.post('/catalog/sso-user-role-mappings/sync', validate([body('sso_user_id').notEmpty().withMessage('sso_user_id is required'), body('realm').notEmpty().withMessage('realm is required'), body('role_names').optional().isArray(), body('roleNames').optional().isArray(), body('roles').optional().isArray()]), rbacController.syncSsoUserCatalogRoles);
router.get('/catalog/sso-user-role-mappings', validate([query('sso_user_id').optional().isString(), query('realm').optional().isString(), query('limit').optional().isInt({
  min: 1,
  max: 500
}), query('offset').optional().isInt({
  min: 0
})]), rbacController.listSsoUserRoleMappings);
router.get('/catalog/external-users/:externalUserId/roles', validate([param('externalUserId').notEmpty().isLength({
  max: 512
})]), rbacController.listExternalUserRoles);
router.post('/catalog/external-users/:externalUserId/roles', validate([param('externalUserId').notEmpty().isLength({
  max: 512
}), body().custom((_, {
  req
}) => {
  const roleRef = req.body.role_id ?? req.body.roleId ?? req.body.role_name ?? req.body.roleName;
  if (roleRef === undefined || roleRef === null || String(roleRef).trim() === '') {
    throw new Error('role_id or role_name is required');
  }
  return true;
}), body('role_id').optional(), body('roleId').optional(), body('role_name').optional().isString(), body('roleName').optional().isString()]), rbacController.assignExternalUserRole);
router.delete('/catalog/external-users/:externalUserId/roles/:roleId', validate([param('externalUserId').notEmpty().isLength({
  max: 512
}), param('roleId').isInt().withMessage('roleId must be an integer')]), rbacController.removeExternalUserRole);

// Role management
router.post('/roles', validate([body('role').notEmpty().withMessage('Role is required'), body('inheritedRole').optional().isString().withMessage('Inherited role must be a string'), body('product').optional().custom(value => {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') return true;
  if (Array.isArray(value)) return true;
  throw new Error('Product must be a string, array, or null');
}).withMessage('Product must be a string, array, or null'), body('status').optional().isIn(['active', 'inactive']).withMessage('Status must be active or inactive'), body('description').optional().isString().withMessage('Description must be a string'), body('permission_ids').optional().isArray().withMessage('permission_ids must be an array'), body('perm_ids').optional().isArray(), body('permissionIds').optional().isArray(), body('permIds').optional().isArray()]), rbacController.addRole);
router.delete('/roles/:role', validate([param('role').notEmpty().withMessage('Role is required')]), rbacController.removeRole);
router.get('/roles', rbacController.getAllRoles);
router.get('/dropdown-roles', rbacController.dropdownRoles);
router.get('/roles/:role', validate([param('role').notEmpty().withMessage('Role is required')]), rbacController.getRole);
router.put('/roles/:role', validate([param('role').notEmpty().withMessage('Role is required'), body('product').optional().custom(value => {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') return true;
  if (Array.isArray(value)) return true;
  throw new Error('Product must be a string, array, or null');
}).withMessage('Product must be a string, array, or null'), body('status').optional().isIn(['active', 'inactive']).withMessage('Status must be active or inactive'), body('description').optional().isString().withMessage('Description must be a string'), body('inheritedRole').optional().isString().withMessage('Inherited role must be a string'), body('permission_ids').optional().isArray().withMessage('permission_ids must be an array'), body('perm_ids').optional().isArray(), body('permissionIds').optional().isArray(), body('permIds').optional().isArray()]), rbacController.updateRole);

// Activate role endpoint
router.patch('/roles/:role/activate', validate([param('role').notEmpty().withMessage('Role is required')]), rbacController.activateRole);

// Deactivate role endpoint
router.patch('/roles/:role/deactivate', validate([param('role').notEmpty().withMessage('Role is required')]), rbacController.deactivateRole);

// User role assignment
router.post('/users/:userId/roles', validate([param('userId').notEmpty().withMessage('User ID is required'), body('role').notEmpty().withMessage('Role is required')]), rbacController.assignUserRole);
router.delete('/users/:userId/roles/:role', validate([param('userId').notEmpty().withMessage('User ID is required'), param('role').notEmpty().withMessage('Role is required')]), rbacController.removeUserRole);
router.get('/users/:userId/roles', validate([param('userId').notEmpty().withMessage('User ID is required')]), rbacController.getUserRoles);

// Permission management
router.post('/permissions', validate([body('subject').notEmpty().withMessage('Subject is required'), body('object').notEmpty().withMessage('Object is required'), body('action').notEmpty().withMessage('Action is required'), body('effect').optional().isIn(['allow', 'deny']).withMessage('Effect must be allow or deny')]), rbacController.addPermission);
router.delete('/permissions', validate([body('subject').notEmpty().withMessage('Subject is required'), body('object').notEmpty().withMessage('Object is required'), body('action').notEmpty().withMessage('Action is required')]), rbacController.removePermission);
router.get('/roles/:role/permissions', validate([param('role').notEmpty().withMessage('Role is required')]), rbacController.getRolePermissions);

// Get all policies
router.get('/policies', rbacController.getAllPolicies);
module.exports = router;

/***/ },

/***/ 734
(module, __unused_webpack_exports, __webpack_require__) {



function ownKeys(e, r) { var t = Object.keys(e); if (Object.getOwnPropertySymbols) { var o = Object.getOwnPropertySymbols(e); r && (o = o.filter(function (r) { return Object.getOwnPropertyDescriptor(e, r).enumerable; })), t.push.apply(t, o); } return t; }
function _objectSpread(e) { for (var r = 1; r < arguments.length; r++) { var t = null != arguments[r] ? arguments[r] : {}; r % 2 ? ownKeys(Object(t), !0).forEach(function (r) { _defineProperty(e, r, t[r]); }) : Object.getOwnPropertyDescriptors ? Object.defineProperties(e, Object.getOwnPropertyDescriptors(t)) : ownKeys(Object(t)).forEach(function (r) { Object.defineProperty(e, r, Object.getOwnPropertyDescriptor(t, r)); }); } return e; }
function _defineProperty(e, r, t) { return (r = _toPropertyKey(r)) in e ? Object.defineProperty(e, r, { value: t, enumerable: !0, configurable: !0, writable: !0 }) : e[r] = t, e; }
function _toPropertyKey(t) { var i = _toPrimitive(t, "string"); return "symbol" == typeof i ? i : i + ""; }
function _toPrimitive(t, r) { if ("object" != typeof t || !t) return t; var e = t[Symbol.toPrimitive]; if (void 0 !== e) { var i = e.call(t, r || "default"); if ("object" != typeof i) return i; throw new TypeError("@@toPrimitive must return a primitive value."); } return ("string" === r ? String : Number)(t); }
const casbin = __webpack_require__(166);
const NodeCache = __webpack_require__(11);
const path = __webpack_require__(928);
const logger = __webpack_require__(893);
const database = __webpack_require__(457);
const PgAdapter = __webpack_require__(200);
const fs = __webpack_require__(896);

// Load environment variables directly from .env
(__webpack_require__(818).config)();
class AuthorizationService {
  constructor() {
    this.rbacEnforcer = null;
    this.abacEnforcer = null;
    this.cache = new NodeCache({
      stdTTL: parseInt(process.env.CACHE_TTL, 10) || 300,
      // 5 minutes
      maxKeys: parseInt(process.env.POLICY_CACHE_SIZE, 10) || 1000,
      useClones: false
    });
    this.isInitialized = false;
  }
  async initialize() {
    try {
      logger.info('Initializing Authorization Service...');

      // Initialize database first (index.js may have already initialized — avoid re-seeding)
      if (!database.isConnected) {
        logger.info('Initializing database connection...');
        await database.initialize();
        logger.info('Database connection established');
      } else {
        logger.info('Database connection already established');
      }

      // Test database connectivity
      logger.info('Testing database connectivity...');
      try {
        const testResult = await database.query('SELECT NOW() as current_time');
        logger.info(`Database connectivity test successful: ${testResult.rows[0].current_time}`);
      } catch (dbError) {
        logger.error('Database connectivity test failed:', dbError);
        throw new Error(`Database connectivity test failed: ${dbError.message}`);
      }

      // Initialize RBAC enforcer
      await this.initializeRBACEnforcer();

      // Initialize ABAC enforcer
      await this.initializeABACEnforcer();

      // Load initial policies
      await this.loadInitialPolicies();
      await this.ensureTbiamAdminCasbinGrouping();
      await database.ensureTbiamAdminCatalogDefaults();
      this.isInitialized = true;
      logger.info('Authorization Service initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize Authorization Service:', error);
      throw error;
    }
  }
  async initializeRBACEnforcer() {
    try {
      // Resolve config directory with fallbacks: ENV -> CWD/config -> bundled ../config
      // const fs = require('fs');
      const configDir = process.env.CONFIG_DIR ? path.resolve(process.env.CONFIG_DIR) : fs.existsSync(path.resolve(process.cwd(), 'config')) ? path.resolve(process.cwd(), 'config') : path.resolve(__dirname, '../config');
      const modelPath = path.join(configDir, 'rbac_model.conf');
      logger.info(`Loading RBAC model from: ${modelPath}`);

      // Check if model file exists
      // const fs = require('fs');
      if (!fs.existsSync(modelPath)) {
        throw new Error(`RBAC model file not found at: ${modelPath}`);
      }

      // Create custom PostgreSQL adapter
      const adapter = await PgAdapter.newAdapter(database, 'casbin_rule');
      logger.info('PostgreSQL adapter created successfully');
      this.rbacEnforcer = await casbin.newEnforcer(modelPath, adapter);
      logger.info('Casbin enforcer created successfully');

      // Validate that the model was loaded correctly
      const model = this.rbacEnforcer.getModel();
      if (!model) {
        throw new Error('Failed to load Casbin model');
      }
      logger.info('Casbin model loaded and validated successfully');
      this.rbacEnforcer.enableAutoSave(true);
      logger.info('Auto-save enabled for RBAC enforcer');
      logger.info('RBAC Enforcer initialized with native PostgreSQL adapter');
    } catch (error) {
      logger.error('Error initializing RBAC enforcer:', error);
      throw error;
    }
  }
  async initializeABACEnforcer() {
    try {
      // const fs = require('fs');
      const configDir = process.env.CONFIG_DIR ? path.resolve(process.env.CONFIG_DIR) : fs.existsSync(path.resolve(process.cwd(), 'config')) ? path.resolve(process.cwd(), 'config') : path.resolve(__dirname, '../config');
      const modelPath = path.join(configDir, 'abac_model.conf');

      // Create separate adapter for ABAC (different table)
      const adapter = await PgAdapter.newAdapter(database, 'casbin_abac_rule');
      this.abacEnforcer = await casbin.newEnforcer(modelPath, adapter);
      this.abacEnforcer.enableAutoSave(true);
      logger.info('ABAC Enforcer initialized with native PostgreSQL adapter');
    } catch (error) {
      logger.error('Error initializing ABAC enforcer:', error);
      throw error;
    }
  }
  async loadInitialPolicies() {
    try {
      logger.info('Loading initial RBAC policies...');

      // Check if policies already exist by querying the database directly
      const existingPoliciesQuery = `SELECT COUNT(*) as count FROM casbin_rule WHERE ptype = 'p'`;
      const existingGroupingsQuery = `SELECT COUNT(*) as count FROM casbin_rule WHERE ptype = 'g'`;
      const [policiesResult, groupingsResult] = await Promise.all([database.query(existingPoliciesQuery), database.query(existingGroupingsQuery)]);
      const existingPoliciesCount = parseInt(policiesResult.rows[0].count);
      const existingGroupingsCount = parseInt(groupingsResult.rows[0].count);
      if (existingPoliciesCount > 0 || existingGroupingsCount > 0) {
        logger.info(`Found ${existingPoliciesCount} policies and ${existingGroupingsCount} groupings, loading existing policies`);
        // Load existing policies into the enforcer
        await this.rbacEnforcer.loadPolicy();

        // Verify policies were loaded correctly
        const loadedPolicies = await this.rbacEnforcer.getPolicy();
        const loadedGroupings = await this.rbacEnforcer.getGroupingPolicy();
        logger.info(`Loaded ${loadedPolicies.length} policies and ${loadedGroupings.length} groupings from database`);
        return;
      }
      logger.info('No existing policies found, loading initial policies...');

      // Define role hierarchy - only user and admin as parent roles
      // Other roles can inherit from user or admin
      const roleHierarchy = [
      // Self-referential grouping policies for direct role matching
      // This allows policies like ['user', '/syslog/*', 'GET'] to match when subject is 'user'
      ['user', 'user'], ['admin', 'admin'], ['tbiam-admin', 'tbiam-admin'], ['tbiam-admin', 'admin'], ['tbsysloguser', 'tbsysloguser'], ['tbsyslogadmin', 'tbsyslogadmin']];

      // Define permissions for each role
      const permissions = [
      // User permissions
      ['user', '/api/v1/profile', 'GET|POST|PUT', 'allow'], ['user', '/api/v1/dashboard', 'GET', 'allow'],
      // TBSIEM User permissions (Read-only access)
      ['user', '/tbsiem/*', 'GET', 'allow'], ['user', '/api/v1/tbsiem/*', 'GET', 'allow'], ['user', '/tbsiem/homeDashboard/*', 'GET', 'allow'], ['user', '/tbsiem/ESMV/*', 'GET', 'allow'], ['user', '/tbsiem/securityOperation/*', 'GET', 'allow'], ['user', '/tbsiem/cloudSecurity/*', 'GET', 'allow'], ['user', '/tbsiem/threatDetection/*', 'GET', 'allow'], ['user', '/tbsiem/inventory/*', 'GET', 'allow'], ['user', '/tbsiem/download/csv', 'GET', 'allow'], ['user', '/tbsiem/download/csv/history', 'GET', 'allow'], ['user', '/tbsiem/download/csv/history/*', 'GET', 'allow'],
      // TBSIEM Admin permissions (Full access)
      ['admin', '/tbsiem/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'], ['admin', '/api/v1/tbsiem/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'], ['admin', '/tbsiem/homeDashboard/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'], ['admin', '/tbsiem/ESMV/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'], ['admin', '/tbsiem/securityOperation/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'], ['admin', '/tbsiem/cloudSecurity/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'], ['admin', '/tbsiem/threatDetection/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'], ['admin', '/tbsiem/inventory/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'], ['admin', '/tbsiem/download/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'],
      // TBSYSLOG User permissions (Read-only access - data only)
      ['user', '/syslog/*', 'GET', 'allow'], ['user', '/api/v1/syslog/*', 'GET', 'allow'],
      // TBSYSLOG Admin permissions (Full access - can see input and data)
      ['admin', '/syslog/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'], ['admin', '/api/v1/syslog/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'],
      // TBSYSLOG tbsysloguser permissions (Read-only access - GET only)
      ['tbsysloguser', '/syslog/*', 'GET', 'allow'], ['tbsysloguser', '/api/v1/syslog/*', 'GET', 'allow'],
      // TBSYSLOG tbsyslogadmin permissions (Full access - all methods)
      ['tbsyslogadmin', '/syslog/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'], ['tbsyslogadmin', '/api/v1/syslog/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'],
      // TBUEBA User permissions (Read-only access)
      ['user', '/tbueba/*', 'GET', 'allow'], ['user', '/api/v1/tbueba/*', 'GET', 'allow'],
      // TBUEBA Admin permissions (Full access)
      ['admin', '/tbueba/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'], ['admin', '/api/v1/tbueba/*', 'GET|POST|PUT|PATCH|DELETE', 'allow']

      // SOC Analyst permissions
      // ['soc_analyst', '/api/v1/vulnerabilities', 'GET', 'allow'],
      // ['soc_analyst', '/api/v1/compliance', 'GET', 'allow'],
      // ['soc_analyst', '/api/v1/cve-reports', 'GET', 'allow'],
      // ['soc_analyst', '/api/v1/audit-logs', 'GET', 'allow'],
      // ['soc_analyst', '/api/v1/reports', 'GET', 'allow'],

      // // Read Only permissions
      // ['read_only', '/api/v1/patches', 'GET', 'allow'],
      // ['read_only', '/api/v1/reports', 'GET', 'allow'],
      // ['read_only', '/api/v1/hosts', 'GET', 'allow'],
      // ['read_only', '/api/v1/software', 'GET', 'allow'],
      // ['read_only', '/api/v1/vulnerabilities', 'GET', 'allow'],
      // ['read_only', '/api/v1/compliance', 'GET', 'allow'],

      // // Download Manager permissions
      // ['download_manager', '/api/v1/patches', 'GET|POST', 'allow'],
      // ['download_manager', '/api/v1/downloads', 'GET|POST|PUT', 'allow'],
      // ['download_manager', '/api/v1/repositories', 'GET|POST|PUT', 'allow'],
      // ['download_manager', '/api/v1/patches/download', 'POST', 'allow'],

      // // Approver permissions
      // ['approver', '/api/v1/approvals', 'GET|POST|PUT', 'allow'],
      // ['approver', '/api/v1/deployment-proposals', 'GET|POST|PUT', 'allow'],
      // ['approver', '/api/v1/patches/approve', 'POST', 'allow'],
      // ['approver', '/api/v1/patches', 'GET', 'allow'],

      // // Patch Deployer permissions
      // ['patch_deployer', '/api/v1/deployments', 'GET|POST|PUT', 'allow'],
      // ['patch_deployer', '/api/v1/patches/deploy', 'POST', 'allow'],
      // ['patch_deployer', '/api/v1/ansible', 'GET|POST', 'allow'],
      // ['patch_deployer', '/api/v1/hosts', 'GET|POST|PUT', 'allow'],

      // // Admin permissions
      // ['admin', '/api/v1/users', 'GET|POST|PUT|DELETE', 'allow'],
      // ['admin', '/api/v1/roles', 'GET|POST|PUT', 'allow'],
      // ['admin', '/api/v1/permissions', 'GET|POST|PUT', 'allow'],
      // ['admin', '/api/v1/system/settings', 'GET|POST|PUT', 'allow'],

      // // Super Admin permissions
      // ['super_admin', '/api/v1/system', 'GET|POST|PUT|DELETE', 'allow'],
      // ['super_admin', '/api/v1/backup', 'GET|POST|PUT|DELETE', 'allow'],
      // ['super_admin', '/api/v1/settings', 'GET|POST|PUT|DELETE', 'allow'],
      // ['super_admin', '/api/v1/roles', 'DELETE', 'allow'],
      // ['super_admin', '/api/v1/permissions', 'DELETE', 'allow'],

      // // TBPAM User permissions (Workbench access)
      // ['tbpamuser', '/api/v1/tbpam/workbench/recent-sessions', 'GET', 'allow'],
      // ['tbpamuser', '/api/v1/tbpam/workbench/recent-login', 'GET', 'allow'],
      // ['tbpamuser', '/api/v1/tbpam/workbench/perms/users/self/assets', 'GET', 'allow'],
      // ['tbpamuser', '/api/v1/tbpam/workbench/*', 'GET', 'allow'],

      // // TBPAM Auditor permissions (Audit access)
      // ['tbpamauditer', '/api/v1/tbpam/audit/online-sessions', 'GET', 'allow'],
      // ['tbpamauditer', '/api/v1/tbpam/audit/historical-sessions', 'GET', 'allow'],
      // ['tbpamauditer', '/api/v1/tbpam/audit/session-commands', 'GET', 'allow'],
      // ['tbpamauditer', '/api/v1/tbpam/audit/file-transfers', 'GET', 'allow'],
      // ['tbpamauditer', '/api/v1/tbpam/audit/login-logs', 'GET', 'allow'],
      // ['tbpamauditer', '/api/v1/tbpam/audit/operate-logs', 'GET', 'allow'],
      // ['tbpamauditer', '/api/v1/tbpam/audit/password-change-logs', 'GET', 'allow'],
      // ['tbpamauditer', '/api/v1/tbpam/audit/*', 'GET', 'allow'],

      // // TBPAM Admin permissions (Full TBPAM access)
      // ['tbpamadmin', '/api/v1/tbpam/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'],
      // ['tbpamadmin', '/api/v1/tbpam/workbench/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'],
      // ['tbpamadmin', '/api/v1/tbpam/audit/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'],
      // ['tbpamadmin', '/api/v1/tbpam/users/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'],
      // ['tbpamadmin', '/api/v1/tbpam/sessions/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'],
      // ['tbpamadmin', '/api/v1/tbpam/assets/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'],
      // ['tbpamadmin', '/api/v1/tbpam/commands/*', 'GET|POST|PUT|PATCH|DELETE', 'allow'],
      // ['tbpamadmin', '/api/v1/tbpam/logs/*', 'GET|POST|PUT|PATCH|DELETE', 'allow']
      ];

      // Clear any existing policies in the enforcer to ensure clean state
      logger.info('Clearing existing policies from enforcer...');
      this.rbacEnforcer.clearPolicy();
      logger.info('Existing policies cleared');

      // Reset any filtered state in the adapter
      if (this.rbacEnforcer.getAdapter() && this.rbacEnforcer.getAdapter().resetFilteredState) {
        await this.rbacEnforcer.getAdapter().resetFilteredState();
        logger.info('Adapter filtered state reset');
      }

      // Add role hierarchy
      logger.info('Adding role hierarchy...');
      for (const [role, inheritedRole] of roleHierarchy) {
        const success = await this.rbacEnforcer.addGroupingPolicy(role, inheritedRole);
        logger.debug(`Added role hierarchy: ${role} -> ${inheritedRole}, success: ${success}`);
      }
      logger.info('Role hierarchy added successfully');

      // Add permissions
      logger.info('Adding permissions...');
      for (const [subject, object, action, effect] of permissions) {
        const success = await this.rbacEnforcer.addPolicy(subject, object, action, effect);
        logger.debug(`Added permission: ${subject} -> ${object} -> ${action} -> ${effect}, success: ${success}`);
      }
      logger.info('Permissions added successfully');

      // Save all policies at once
      logger.info('Saving policies to database...');
      try {
        await this.rbacEnforcer.savePolicy();
        logger.info('Policies saved successfully');
      } catch (saveError) {
        logger.error('Error saving policies with enforcer, trying direct database insertion:', saveError);

        // Fallback: Insert policies directly into database
        await this.insertPoliciesDirectly(roleHierarchy, permissions);
        logger.info('Policies inserted directly into database');
      }

      // Log the initialization
      await database.logAction('INITIALIZE_POLICIES', 'SYSTEM', 'SYSTEM', {
        roleHierarchy: roleHierarchy.length,
        permissions: permissions.length,
        timestamp: new Date().toISOString()
      });
      logger.info(`Loaded ${roleHierarchy.length} role relationships and ${permissions.length} permissions`);
    } catch (error) {
      logger.error('Error loading initial policies:', error);
      throw error;
    }
  }

  /**
   * tbiam-admin inherits CyberSIO admin Casbin policies (same as gateway role expansion).
   */
  async ensureTbiamAdminCasbinGrouping() {
    if (!this.rbacEnforcer) {
      return;
    }
    const pairs = [['tbiam-admin', 'tbiam-admin'], ['tbiam-admin', 'admin']];
    for (const [child, parent] of pairs) {
      try {
        const hasPolicy = await this.rbacEnforcer.hasGroupingPolicy(child, parent);
        if (!hasPolicy) {
          await this.rbacEnforcer.addGroupingPolicy(child, parent);
        }
      } catch (e) {
        logger.warn('Casbin tbiam-admin grouping ensure skipped', {
          child,
          parent,
          error: e.message
        });
      }
    }
    try {
      await this.safePersistPolicy();
    } catch (e) {
      logger.warn('Casbin persist after tbiam-admin grouping skipped', {
        error: e.message
      });
    }
  }

  // RBAC Methods
  async enforceRBAC(subject, object, action, environment = {}) {
    const cacheKey = `rbac:${subject}:${object}:${action}`;

    // Check cache first
    const cached = this.cache.get(cacheKey);
    if (cached !== undefined) {
      return cached;
    }
    try {
      const result = await this.rbacEnforcer.enforce(subject, object, action);
      console.log('result of rbac check', result);
      // Cache the result
      this.cache.set(cacheKey, result);

      // Log the access attempt
      await database.logAction('RBAC_CHECK', subject, object, {
        action,
        result,
        environment,
        cached: false
      });
      logger.debug(`RBAC check: ${subject} -> ${object} -> ${action} = ${result}`);
      return result;
    } catch (error) {
      logger.error('RBAC enforcement error:', error);
      return false;
    }
  }

  // ABAC Methods
  async enforceABAC(subject, object, action, environment = {}) {
    const cacheKey = `abac:${JSON.stringify({
      subject,
      object,
      action,
      environment
    })}`;
    const cached = this.cache.get(cacheKey);
    if (cached !== undefined) {
      return cached;
    }
    try {
      const result = await this.abacEnforcer.enforce(subject, object, action, environment);
      this.cache.set(cacheKey, result);

      // Log the access attempt
      await database.logAction('ABAC_CHECK', subject, object, {
        action,
        result,
        environment,
        cached: false
      });
      logger.debug(`ABAC check: ${subject} -> ${object} -> ${action} = ${result}`);
      return result;
    } catch (error) {
      logger.error('ABAC enforcement error:', error);
      return false;
    }
  }

  // --- Catalog permissions (SQL `permissions` + `role_perms_mappings`) ---

  async createCatalogPermission(permissionName, description = null) {
    const row = await database.createPermission(permissionName, description);
    await database.logAction('CREATE_CATALOG_PERMISSION', permissionName, String(row.id), {
      type: 'catalog_permission'
    });
    return row;
  }
  async createCatalogPermissions(permissionNames, description = null) {
    const names = Array.isArray(permissionNames) ? permissionNames : [permissionNames];
    const created = [];
    for (const name of names) {
      if (!name || typeof name !== 'string') continue;
      try {
        created.push(await this.createCatalogPermission(name.trim(), description));
      } catch (e) {
        if (e.code === '23505') {
          logger.warn(`Catalog permission already exists: ${name}`);
        } else {
          throw e;
        }
      }
    }
    return created;
  }
  async getCatalogPermissionById(id) {
    return database.getPermissionById(id);
  }
  async listCatalogPermissions(query = {}) {
    return database.listPermissions(query);
  }
  async updateCatalogPermission(id, updates) {
    const row = await database.updatePermission(id, updates);
    if (row) {
      await database.logAction('UPDATE_CATALOG_PERMISSION', String(id), row.permission_name, {
        type: 'catalog_permission'
      });
    }
    return row;
  }
  async deleteCatalogPermission(id) {
    const row = await database.deletePermission(id);
    if (row) {
      await database.logAction('DELETE_CATALOG_PERMISSION', row.permission_name, String(id), {
        type: 'catalog_permission'
      });
    }
    return row;
  }
  async addCatalogPermissionsToRole(roleId, permIds) {
    const role = await database.getRoleById(roleId);
    if (!role) return {
      ok: false,
      error: 'ROLE_NOT_FOUND'
    };
    const ids = Array.isArray(permIds) ? permIds : [permIds];
    const added = [];
    for (const permId of ids) {
      const perm = await database.getPermissionById(permId);
      if (!perm) continue;
      await database.addRolePermissionMapping(roleId, permId);
      added.push(permId);
    }
    await database.logAction('MAP_ROLE_CATALOG_PERMS', role.role_name, String(roleId), {
      permIds: added,
      type: 'role_perm_mapping'
    });
    return {
      ok: true,
      roleId,
      added
    };
  }
  async removeCatalogPermissionFromRole(roleId, permId) {
    const role = await database.getRoleById(roleId);
    if (!role) return {
      ok: false,
      error: 'ROLE_NOT_FOUND'
    };
    const row = await database.removeRolePermissionMapping(roleId, permId);
    await database.logAction('UNMAP_ROLE_CATALOG_PERM', role.role_name, String(permId), {
      roleId,
      type: 'role_perm_mapping'
    });
    return {
      ok: true,
      removed: !!row
    };
  }
  async replaceCatalogPermissionsForRole(roleId, permIds) {
    const role = await database.getRoleById(roleId);
    if (!role) return {
      ok: false,
      error: 'ROLE_NOT_FOUND'
    };
    const ids = Array.isArray(permIds) ? permIds : [];
    for (const permId of ids) {
      const perm = await database.getPermissionById(permId);
      if (!perm) {
        return {
          ok: false,
          error: 'PERMISSION_NOT_FOUND',
          permId
        };
      }
    }
    await database.setRolePermissionMappings(roleId, ids);
    await database.logAction('REPLACE_ROLE_CATALOG_PERMS', role.role_name, String(roleId), {
      permIds: ids,
      type: 'role_perm_mapping'
    });
    return {
      ok: true,
      roleId,
      permIds: ids
    };
  }
  async listCatalogPermissionsForRole(roleId) {
    const role = await database.getRoleById(roleId);
    if (!role) return null;
    const permissions = await database.listPermissionsForRole(roleId);
    return {
      role,
      permissions
    };
  }
  async assignExternalUserRole(externalUserId, roleId) {
    const role = await database.getRoleById(roleId);
    if (!role) return {
      ok: false,
      error: 'ROLE_NOT_FOUND'
    };
    const row = await database.addExternalUserRole(externalUserId, roleId);
    await database.logAction('ASSIGN_EXTERNAL_USER_ROLE', externalUserId, role.role_name, {
      roleId,
      type: 'external_user_role'
    });
    return {
      ok: true,
      mapping: row
    };
  }

  /**
   * Resolve catalog permission for a TB IAM role name (tbiam-admin, tbiam-manager-2, …).
   */
  resolveTbiamRoleCatalogMeta(roleName) {
    const key = String(roleName || '').trim().toLowerCase().replace(/_/g, '-');
    const product = [{
      label: 'tbiam',
      value: 'tbiam'
    }];
    if (key === 'tbiam-admin') {
      return {
        permissionNames: ['tbiam.admin', 'cyb.admin'],
        permissionName: 'tbiam.admin',
        product,
        description: 'TB IAM admin — /iam console'
      };
    }
    if (key === 'tbiam-manager' || /^tbiam-manager-\d+$/.test(key)) {
      return {
        permissionName: 'tbiam.manager',
        product,
        description: 'TB IAM manager — /iamuser'
      };
    }
    if (key === 'tbiam-user' || key === 'tbiam-read-only-user' || /^tbiam-user-\d+$/.test(key)) {
      return {
        permissionName: 'tbiam.user',
        product,
        description: 'TB IAM end user — /iamuser'
      };
    }
    return null;
  }
  isTbiamCatalogRoleName(roleName) {
    return this.resolveTbiamRoleCatalogMeta(roleName) != null;
  }
  async mergeTbiamAdminRequiredPermissionIds(permIds = []) {
    const merged = [...(Array.isArray(permIds) ? permIds : [])];
    for (const permName of ['cyb.admin', 'tbiam.admin']) {
      const perm = await database.getPermissionByName(permName);
      if (perm && !merged.includes(perm.id)) {
        merged.push(perm.id);
      }
    }
    return merged;
  }
  async ensureTbiamCatalogRole(roleName) {
    const meta = this.resolveTbiamRoleCatalogMeta(roleName);
    if (!meta) return {
      ok: false,
      error: 'NOT_TBIAM_ROLE',
      roleName
    };
    let role = await database.getRole(roleName);
    if (!role) {
      role = await database.createRole(roleName, null, 'active', meta.description);
      if (meta.product && meta.product.length > 0) {
        await database.query(`
            UPDATE rbac_roles
            SET product = $1::jsonb
            WHERE role_name = $2
              AND (
                product IS NULL
                OR product = '[]'::jsonb
                OR jsonb_array_length(product) = 0
              )
          `, [JSON.stringify(meta.product), roleName], {
          isWrite: true
        });
        role = await database.getRole(roleName);
      }
    }
    const permNames = Array.isArray(meta.permissionNames) ? meta.permissionNames : meta.permissionName ? [meta.permissionName] : [];
    for (const permName of permNames) {
      const perm = await database.getPermissionByName(permName);
      if (perm) {
        await database.addRolePermissionMapping(role.id, perm.id);
      }
    }
    const normalizedKey = String(roleName || '').trim().toLowerCase().replace(/_/g, '-');
    if (normalizedKey === 'tbiam-admin') {
      await database.ensureTbiamAdminCatalogDefaults();
    }

    // Never overwrite product on existing catalog roles (admin UI assignments must persist).
    return {
      ok: true,
      role
    };
  }

  /**
   * Replace external-user catalog mappings from IAM/Keycloak role names (SSO sync).
   */
  async syncExternalUserCatalogRoles(externalUserId, roleNames = []) {
    const extId = String(externalUserId || '').trim();
    if (!extId) return {
      ok: false,
      error: 'EXTERNAL_USER_ID_REQUIRED'
    };
    const desired = [...new Set((Array.isArray(roleNames) ? roleNames : []).map(r => String(r || '').trim()).filter(r => r && this.isTbiamCatalogRoleName(r)))];
    const existing = await database.listExternalUserRoles(extId);
    const desiredSet = new Set(desired);
    const assigned = [];
    for (const roleName of desired) {
      const ensured = await this.ensureTbiamCatalogRole(roleName);
      if (!ensured.ok) continue;
      const already = existing.some(row => row.role_name === roleName);
      if (!already) {
        await database.addExternalUserRole(extId, ensured.role.id);
      }
      assigned.push(roleName);
      if (this.rbacEnforcer) {
        try {
          await this.rbacEnforcer.addGroupingPolicy(extId, roleName);
        } catch (e) {
          logger.warn('Casbin grouping policy add skipped', {
            externalUserId: extId,
            roleName,
            error: e.message
          });
        }
      }
    }
    for (const row of existing) {
      if (!desiredSet.has(row.role_name)) {
        await database.removeExternalUserRole(extId, row.role_id);
        if (this.rbacEnforcer) {
          try {
            await this.rbacEnforcer.removeGroupingPolicy(extId, row.role_name);
          } catch (e) {
            logger.warn('Casbin grouping policy remove skipped', {
              externalUserId: extId,
              roleName: row.role_name,
              error: e.message
            });
          }
        }
      }
    }
    await database.logAction('SYNC_EXTERNAL_USER_CATALOG_ROLES', extId, assigned.join(','), {
      roleNames: assigned,
      type: 'external_user_role_sync'
    });
    return {
      ok: true,
      external_user_id: extId,
      role_names: assigned
    };
  }
  async removeExternalUserRole(externalUserId, roleId) {
    const row = await database.removeExternalUserRole(externalUserId, roleId);
    await database.logAction('REMOVE_EXTERNAL_USER_ROLE', externalUserId, String(roleId), {
      type: 'external_user_role'
    });
    return {
      ok: true,
      removed: !!row
    };
  }
  async listExternalUserRoles(externalUserId) {
    return database.listExternalUserRoles(externalUserId);
  }

  /**
   * Full catalog + Casbin view for an external user id (IdP subject, etc.).
   */
  async getExternalUserProfile(externalUserId) {
    const rows = await database.getExternalUserProfileDetailRows(externalUserId);
    const byMapping = new Map();
    const allPermById = new Map();
    const productSet = new Set();
    const addProducts = productJson => {
      if (productJson == null) return;
      if (Array.isArray(productJson)) {
        productJson.forEach(p => {
          if (p != null && String(p).trim() !== '') productSet.add(String(p).trim());
        });
      } else if (typeof productJson === 'string' && productJson.trim() !== '') {
        productSet.add(productJson.trim());
      }
    };
    for (const row of rows) {
      const mid = row.mapping_id;
      if (!byMapping.has(mid)) {
        byMapping.set(mid, {
          mapping_id: row.mapping_id,
          mapping_created_at: row.mapping_created_at,
          role: {
            id: row.role_id,
            role_name: row.role_name,
            product: row.product,
            status: row.role_status,
            description: row.role_description
          },
          catalog_permissions: []
        });
        addProducts(row.product);
      }
      if (row.permission_id != null) {
        const perm = {
          id: row.permission_id,
          permission_name: row.permission_name,
          description: row.permission_description
        };
        const assignment = byMapping.get(mid);
        if (!assignment.catalog_permissions.some(p => p.id === perm.id)) {
          assignment.catalog_permissions.push(perm);
        }
        allPermById.set(perm.id, perm);
      }
    }
    const role_assignments = Array.from(byMapping.values());
    const catalog_permissions = Array.from(allPermById.values()).sort((a, b) => (a.permission_name || '').localeCompare(b.permission_name || ''));
    const catalog_permission_ids = catalog_permissions.map(p => p.id);
    let casbin_roles = [];
    let casbin_implicit_permissions = [];
    try {
      if (this.rbacEnforcer) {
        casbin_roles = await this.rbacEnforcer.getRolesForUser(externalUserId.toString());
        if (typeof this.rbacEnforcer.getImplicitPermissionsForUser === 'function') {
          casbin_implicit_permissions = (await this.rbacEnforcer.getImplicitPermissionsForUser(externalUserId.toString())) || [];
        }
      }
    } catch (e) {
      logger.warn('Casbin profile enrichment failed:', e.message);
    }
    return {
      external_user_id: externalUserId,
      role_assignments,
      roles_summary: role_assignments.map(a => ({
        mapping_id: a.mapping_id,
        role_id: a.role.id,
        role_name: a.role.role_name,
        status: a.role.status
      })),
      products: Array.from(productSet).sort(),
      catalog_permission_ids,
      catalog_permissions,
      casbin_roles,
      casbin_implicit_permissions
    };
  }

  /**
   * SSO user profile (realm + sso_user_id from dist-api-gateway sso_users table).
   */
  async getSsoUserProfile(ssoUserId, realm) {
    const extId = String(ssoUserId || '').trim();
    const realmName = String(realm || '').trim();
    if (!extId || !realmName) {
      return {
        ok: false,
        error: 'SSO_USER_ID_AND_REALM_REQUIRED'
      };
    }
    const rows = await database.getSsoUserProfileDetailRows(extId, realmName);
    const byMapping = new Map();
    const allPermById = new Map();
    const productSet = new Set();
    const addProducts = productJson => {
      if (productJson == null) return;
      if (Array.isArray(productJson)) {
        productJson.forEach(p => {
          if (p != null && String(p).trim() !== '') productSet.add(String(p).trim());
        });
      } else if (typeof productJson === 'string' && productJson.trim() !== '') {
        productSet.add(productJson.trim());
      }
    };
    for (const row of rows) {
      const mid = row.mapping_id;
      if (!byMapping.has(mid)) {
        byMapping.set(mid, {
          mapping_id: row.mapping_id,
          mapping_created_at: row.mapping_created_at,
          role: {
            id: row.role_id,
            role_name: row.role_name,
            product: row.product,
            status: row.role_status,
            description: row.role_description
          },
          catalog_permissions: []
        });
        addProducts(row.product);
      }
      if (row.permission_id != null) {
        const perm = {
          id: row.permission_id,
          permission_name: row.permission_name,
          description: row.permission_description
        };
        const assignment = byMapping.get(mid);
        if (!assignment.catalog_permissions.some(p => p.id === perm.id)) {
          assignment.catalog_permissions.push(perm);
        }
        allPermById.set(perm.id, perm);
      }
    }
    const role_assignments = Array.from(byMapping.values());
    const catalog_permissions = Array.from(allPermById.values()).sort((a, b) => (a.permission_name || '').localeCompare(b.permission_name || ''));
    const casbinSubject = `${realmName}:${extId}`;
    let casbin_roles = [];
    let casbin_implicit_permissions = [];
    try {
      if (this.rbacEnforcer) {
        casbin_roles = await this.rbacEnforcer.getRolesForUser(casbinSubject);
        if (typeof this.rbacEnforcer.getImplicitPermissionsForUser === 'function') {
          casbin_implicit_permissions = (await this.rbacEnforcer.getImplicitPermissionsForUser(casbinSubject)) || [];
        }
      }
    } catch (e) {
      logger.warn('Casbin SSO profile enrichment failed:', e.message);
    }
    return {
      sso_user_id: extId,
      realm: realmName,
      keycloak_id: rows[0]?.keycloak_id || null,
      username: rows[0]?.username || null,
      role_assignments,
      roles_summary: role_assignments.map(a => ({
        mapping_id: a.mapping_id,
        role_id: a.role.id,
        role_name: a.role.role_name,
        status: a.role.status
      })),
      products: Array.from(productSet).sort(),
      catalog_permission_ids: catalog_permissions.map(p => p.id),
      catalog_permissions,
      casbin_roles,
      casbin_implicit_permissions
    };
  }

  /**
   * Replace SSO user catalog role mappings (Keycloak / TB IAM sync from gateway).
   */
  async syncSsoUserCatalogRoles({
    sso_user_id,
    realm,
    keycloak_id,
    username,
    role_names = []
  }) {
    const ssoUserId = String(sso_user_id || '').trim();
    const realmName = String(realm || '').trim();
    if (!ssoUserId || !realmName) {
      return {
        ok: false,
        error: 'SSO_USER_ID_AND_REALM_REQUIRED'
      };
    }
    const desiredRoleIds = [];
    const assigned = [];
    const normalizedNames = [...new Set((Array.isArray(role_names) ? role_names : []).map(r => String(r || '').trim().toLowerCase().replace(/_/g, '-')).filter(r => r && this.isTbiamCatalogRoleName(r)))];
    for (const roleName of normalizedNames) {
      let roleId = await this.resolveCatalogRoleId(roleName);
      if (roleId == null && this.isTbiamCatalogRoleName(roleName)) {
        const ensured = await this.ensureTbiamCatalogRole(roleName);
        if (ensured.ok) roleId = ensured.role.id;
      }
      if (roleId == null) continue;
      await database.upsertSsoUserRoleMapping({
        sso_user_id: ssoUserId,
        realm: realmName,
        keycloak_id: keycloak_id || null,
        username: username || null,
        role_id: roleId
      });
      desiredRoleIds.push(roleId);
      assigned.push(roleName);
    }
    await database.deleteSsoUserRoleMappingsExcept(ssoUserId, realmName, desiredRoleIds);
    await database.logAction('SYNC_SSO_USER_CATALOG_ROLES', ssoUserId, assigned.join(','), {
      realm: realmName,
      roleNames: assigned,
      type: 'sso_user_role_sync'
    });
    return {
      ok: true,
      sso_user_id: ssoUserId,
      realm: realmName,
      role_names: assigned
    };
  }

  /**
   * Accept numeric catalog role id or role name (e.g. "Admin" -> admin).
   * Auto-provisions legacy CyberSIO platform roles used by the user-management UI.
   */
  async resolveCatalogRoleId(roleIdOrName) {
    if (roleIdOrName === undefined || roleIdOrName === null) return null;
    const raw = String(roleIdOrName).trim();
    if (!raw) return null;
    if (/^\d+$/.test(raw)) {
      const roleId = parseInt(raw, 10);
      const role = await database.getRoleById(roleId);
      return role ? roleId : null;
    }
    let role = await database.getRole(raw);
    if (!role) {
      role = await database.getRoleByNameInsensitive(raw);
    }
    const normalized = raw.toLowerCase().replace(/[\s-]+/g, '_');
    const legacyPlatformRoles = ['admin', 'user', 'super_admin', 'super_user'];
    if (!role && legacyPlatformRoles.includes(normalized)) {
      role = await database.getRoleByNameInsensitive(normalized);
      if (!role) {
        const created = await database.createRole(normalized, [{
          label: 'cybersio',
          value: 'cybersio'
        }], 'active', `CyberSIO platform ${normalized} role`);
        role = created;
        logger.info('Provisioned legacy CyberSIO catalog role', {
          role_name: normalized,
          role_id: created.id
        });
      }
    }
    return role ? role.id : null;
  }
  async createExternalUserRoleMappingRecord(externalUserId, roleId) {
    const role = await database.getRoleById(roleId);
    if (!role) return {
      ok: false,
      error: 'ROLE_NOT_FOUND'
    };
    try {
      const row = await database.createExternalUserRoleMappingStrict(externalUserId, roleId);
      await database.logAction('CREATE_EXTERNAL_USER_ROLE_MAP', externalUserId, String(row.id), {
        roleId,
        type: 'external_user_role_mapping'
      });
      return {
        ok: true,
        mapping: row
      };
    } catch (e) {
      if (e.code === '23505') {
        return {
          ok: false,
          error: 'Mapping already exists for this external_user_id and role_id',
          code: 'DUPLICATE'
        };
      }
      if (e.code === '23503') {
        return {
          ok: false,
          error: 'Invalid role_id (role not found)',
          code: 'FK_VIOLATION'
        };
      }
      throw e;
    }
  }
  async getExternalUserRoleMappingRecord(id) {
    const row = await database.getExternalUserRoleMappingById(id);
    return row ? {
      ok: true,
      mapping: row
    } : {
      ok: false,
      error: 'NOT_FOUND'
    };
  }
  async listExternalUserRoleMappingRecords(query) {
    const rows = await database.listExternalUserRoleMappings(query);
    return {
      ok: true,
      mappings: rows,
      count: rows.length
    };
  }

  /**
   * Update mapping: URL param is current role_id; body has external user id and new role_id.
   * Uniquely identifies row by (user_id, current role_id in path).
   */
  async updateExternalUserRoleMappingByPathRole(currentRoleId, body) {
    const externalUserId = body.user_id ?? body.external_user_id ?? body.externalUserId ?? body.userId;
    const newRoleIdRaw = body.role_id ?? body.roleId ?? body.new_role_id;
    const oldRoleId = parseInt(currentRoleId, 10);
    if (externalUserId === undefined || externalUserId === null || String(externalUserId).trim() === '') {
      return {
        ok: false,
        error: 'USER_ID_REQUIRED',
        message: 'user_id or external_user_id is required in body'
      };
    }
    if (newRoleIdRaw === undefined || newRoleIdRaw === null || String(newRoleIdRaw).trim() === '') {
      return {
        ok: false,
        error: 'NEW_ROLE_REQUIRED',
        message: 'role_id (new role) is required in body'
      };
    }
    const newRoleId = parseInt(newRoleIdRaw, 10);
    if (Number.isNaN(newRoleId)) {
      return {
        ok: false,
        error: 'NEW_ROLE_REQUIRED',
        message: 'role_id must be an integer'
      };
    }
    if (Number.isNaN(oldRoleId)) {
      return {
        ok: false,
        error: 'INVALID_PATH_ROLE'
      };
    }
    const newRole = await database.getRoleById(newRoleId);
    if (!newRole) return {
      ok: false,
      error: 'ROLE_NOT_FOUND'
    };
    try {
      const updated = await database.updateExternalUserRoleMappingNewRole(String(externalUserId).trim(), oldRoleId, newRoleId);
      if (!updated) return {
        ok: false,
        error: 'NOT_FOUND'
      };
      const mapping = await database.getExternalUserRoleMappingById(updated.id);
      await database.logAction('UPDATE_EXTERNAL_USER_ROLE_MAP', mapping.external_user_id, String(mapping.id), {
        oldRoleId,
        newRoleId,
        type: 'external_user_role_mapping',
        byPathRole: true
      });
      return {
        ok: true,
        mapping
      };
    } catch (e) {
      if (e.code === '23505') {
        return {
          ok: false,
          error: 'User already has this role_id',
          code: 'DUPLICATE'
        };
      }
      if (e.code === '23503') {
        return {
          ok: false,
          error: 'Invalid role_id',
          code: 'FK_VIOLATION'
        };
      }
      throw e;
    }
  }
  async deleteExternalUserRoleMappingRecord(id) {
    const existing = await database.getExternalUserRoleMappingById(id);
    if (!existing) return {
      ok: false,
      error: 'NOT_FOUND'
    };
    await database.deleteExternalUserRoleMappingById(id);
    await database.logAction('DELETE_EXTERNAL_USER_ROLE_MAP', existing.external_user_id, String(id), {
      roleId: existing.role_id,
      type: 'external_user_role_mapping'
    });
    return {
      ok: true,
      deleted: existing
    };
  }
  async deleteExternalUserRoleMappingByPair(externalUserId, roleId) {
    const row = await database.removeExternalUserRole(externalUserId, roleId);
    if (!row) return {
      ok: false,
      error: 'NOT_FOUND'
    };
    await database.logAction('DELETE_EXTERNAL_USER_ROLE_MAP', externalUserId, String(roleId), {
      byPair: true,
      type: 'external_user_role_mapping'
    });
    return {
      ok: true,
      deleted: row
    };
  }

  /**
   * Normalize catalog permission ids from API body.
   * @param {unknown} permissionIds
   * @returns {number[]|undefined} undefined = field omitted (do not change mappings on update)
   */
  normalizeCatalogPermissionIds(permissionIds) {
    if (permissionIds === undefined || permissionIds === null) return undefined;
    if (!Array.isArray(permissionIds)) return undefined;
    const nums = permissionIds.map(x => parseInt(x, 10)).filter(n => !Number.isNaN(n) && n > 0);
    return [...new Set(nums)];
  }

  // Role Management
  async addRole(role, inheritedRole = null, product = null, status = 'active', description = null, catalogPermissionIds = undefined) {
    try {
      logger.info(`Adding role: ${role} (inherits from ${inheritedRole}, product: ${product}, status: ${status})`);

      // Validate inputs
      if (!role || typeof role !== 'string') {
        logger.error('Invalid role parameter:', role);
        return {
          success: false,
          error: 'Invalid role parameter'
        };
      }
      if (inheritedRole && typeof inheritedRole !== 'string') {
        logger.error('Invalid inheritedRole parameter:', inheritedRole);
        return {
          success: false,
          error: 'Invalid inheritedRole parameter'
        };
      }
      if (status && !['active', 'inactive'].includes(status)) {
        logger.error('Invalid status parameter. Must be "active" or "inactive":', status);
        return {
          success: false,
          error: 'Invalid status parameter'
        };
      }

      // Check if role already exists
      const existingRole = await this.getRole(role);
      if (existingRole) {
        logger.warn(`Role ${role} already exists`);
        return {
          success: false,
          error: 'Role already exists',
          code: 'ROLE_EXISTS'
        };
      }

      // First, create the role in the database with extended fields
      let dbRole;
      try {
        dbRole = await database.createRole(role, product, status, description);
        logger.info(`Role ${role} created in database with id ${dbRole.id}, product: ${product}, status: ${status}`);
      } catch (dbError) {
        if (dbError.code === '23505') {
          // Unique constraint violation
          logger.warn(`Role ${role} already exists in database`);
          return {
            success: false,
            error: 'Role already exists',
            code: 'ROLE_EXISTS'
          };
        } else {
          logger.error(`Failed to create role ${role} in database:`, dbError);
          return {
            success: false,
            error: 'Failed to create role in database'
          };
        }
      }

      // Map catalog permission ids → role (before Casbin so we can delete the role row on failure)
      if (catalogPermissionIds !== undefined) {
        let permIdsToSync = catalogPermissionIds;
        if (String(role || '').trim().toLowerCase().replace(/_/g, '-') === 'tbiam-admin') {
          permIdsToSync = await this.mergeTbiamAdminRequiredPermissionIds(catalogPermissionIds);
        }
        const sync = await this.replaceCatalogPermissionsForRole(dbRole.id, permIdsToSync);
        if (!sync.ok) {
          await database.deleteRole(role);
          if (sync.error === 'PERMISSION_NOT_FOUND') {
            return {
              success: false,
              error: `Unknown permission id: ${sync.permId}`,
              code: 'PERMISSION_NOT_FOUND'
            };
          }
          return {
            success: false,
            error: 'Failed to map catalog permissions',
            code: 'PERMISSION_MAP_FAILED'
          };
        }
      }

      // Ensure enforcer is in a clean state before proceeding
      await this.ensureCleanEnforcerState();
      if (inheritedRole) {
        try {
          // Check if the inherited role exists
          const inheritedRoleExists = await this.getRole(inheritedRole);
          if (!inheritedRoleExists) {
            logger.error(`Inherited role ${inheritedRole} not found`);
            // Clean up the created role
            await database.deleteRole(role);
            return {
              success: false,
              error: `Inherited role '${inheritedRole}' not found`
            };
          }

          // Add the role inheritance policy
          let success = false;
          try {
            logger.debug(`Attempting to add grouping policy: ${role} -> ${inheritedRole}`);
            success = await this.rbacEnforcer.addGroupingPolicy(role, inheritedRole);
            logger.debug(`addGroupingPolicy result: ${success}`);
          } catch (policyError) {
            logger.warn('addGroupingPolicy failed, trying alternative approach:', policyError.message);
            success = false;
          }
          if (success) {
            logger.debug('addGroupingPolicy succeeded, proceeding with persistence...');
            // Use the adapter's specialized method for role inheritance
            const adapter = this.rbacEnforcer.getAdapter();
            if (adapter && typeof adapter.addRoleInheritance === 'function') {
              // Use the specialized method to avoid filtered policy issues
              logger.debug('Using specialized addRoleInheritance method');
              await adapter.addRoleInheritance(role, inheritedRole);
              logger.info(`Role ${role} successfully added with inheritance from ${inheritedRole}`);
            } else if (adapter && typeof adapter.addPolicy === 'function') {
              // Fallback to the general addPolicy method
              logger.debug('Using fallback addPolicy method');
              await adapter.addPolicy('g', 'g', [role, inheritedRole]);
              logger.info(`Role ${role} successfully added with inheritance from ${inheritedRole}`);
            } else {
              // Last resort: use safe save
              logger.warn('Using fallback safePersistPolicy method');
              await this.safePersistPolicy();
            }
            this.clearCache();
            try {
              await database.logAction('ADD_ROLE', role, inheritedRole, {
                success: true,
                type: 'role_hierarchy'
              });
            } catch (logError) {
              logger.warn('Failed to log action, but role was added successfully:', logError.message);
            }
            logger.info(`Role ${role} successfully added with inheritance from ${inheritedRole}`);
            return {
              success: true
            };
          } else {
            // If addGroupingPolicy failed, try to add the policy directly to the database
            logger.warn('addGroupingPolicy failed, trying direct database insertion...');
            try {
              const adapter = this.rbacEnforcer.getAdapter();
              if (adapter && typeof adapter.addRoleInheritance === 'function') {
                logger.debug('Using direct database insertion via addRoleInheritance');
                await adapter.addRoleInheritance(role, inheritedRole);
                logger.info(`Role ${role} added directly to database with inheritance from ${inheritedRole}`);

                // Reload policies to sync the enforcer
                logger.debug('Reloading policies to sync enforcer state');
                await this.safeReloadPolicies();
                this.clearCache();
                try {
                  await database.logAction('ADD_ROLE', role, inheritedRole, {
                    success: true,
                    type: 'role_hierarchy',
                    method: 'direct_database_insertion'
                  });
                } catch (logError) {
                  logger.warn('Failed to log action, but role was added successfully:', logError.message);
                }
                return {
                  success: true
                };
              }
            } catch (directError) {
              logger.error('Direct database insertion also failed:', directError);
            }

            // Final attempt: try to reload policies and check if the role was somehow added
            logger.warn('All methods failed, attempting final recovery...');
            try {
              await this.safeReloadPolicies();

              // Check if the role exists after reload
              const finalCheck = await this.rbacEnforcer.getRolesForUser(role);
              if (finalCheck.includes(inheritedRole)) {
                logger.info(`Role ${role} found after recovery, operation may have succeeded`);
                this.clearCache();
                return {
                  success: true
                };
              }
            } catch (recoveryError) {
              logger.error('Final recovery attempt failed:', recoveryError);
            }
            logger.error(`Failed to add role ${role} with inheritance from ${inheritedRole}`);
            // Clean up the created role
            await database.deleteRole(role);
            return {
              success: false,
              error: 'Failed to add role inheritance'
            };
          }
        } catch (innerError) {
          logger.error(`Inner error during role addition: ${innerError.message}`);
          // Try one more recovery attempt
          try {
            await this.safeReloadPolicies();
            const finalCheck = await this.rbacEnforcer.getRolesForUser(role);
            if (finalCheck.includes(inheritedRole)) {
              logger.info(`Role ${role} found after inner error recovery`);
              return {
                success: true
              };
            }
          } catch (recoveryError) {
            logger.error('Recovery after inner error failed:', recoveryError);
          }
          // Clean up the created role
          await database.deleteRole(role);
          return {
            success: false,
            error: 'Failed to add role inheritance'
          };
        }
      } else {
        // No inheritance, just log the action
        try {
          await database.logAction('ADD_ROLE', role, null, {
            success: true,
            type: 'role_creation'
          });
        } catch (logError) {
          logger.warn('Failed to log action, but role was added successfully:', logError.message);
        }
        logger.info(`Role ${role} successfully added without inheritance`);
        return {
          success: true
        };
      }
    } catch (error) {
      logger.error(`Error adding role ${role} with inheritance from ${inheritedRole}:`, error);
      // Clean up the created role if it exists
      try {
        await database.deleteRole(role);
      } catch (cleanupError) {
        logger.warn('Failed to cleanup role during error handling:', cleanupError.message);
      }
      return {
        success: false,
        error: 'Internal server error'
      };
    }
  }
  async removeRole(role) {
    try {
      // Remove from Casbin enforcer
      await this.rbacEnforcer.removeFilteredGroupingPolicy(0, role);
      await this.rbacEnforcer.removeFilteredPolicy(0, role);
      await this.safePersistPolicy();
      this.clearCache();

      // Remove from database
      try {
        await database.deleteRole(role);
        logger.info(`Role ${role} removed from database`);
      } catch (dbError) {
        logger.warn(`Failed to remove role ${role} from database:`, dbError.message);
        // Continue even if database removal fails
      }
      await database.logAction('REMOVE_ROLE', role, null, {
        type: 'role_removal'
      });
      return true;
    } catch (error) {
      logger.error('Error removing role:', error);
      return false;
    }
  }
  async getUserRoles(userId) {
    try {
      return await this.rbacEnforcer.getRolesForUser(userId.toString());
    } catch (error) {
      logger.error('Error getting user roles:', error);
      return [];
    }
  }

  /**
   * Get effective parent role (admin or user) for a given role
   * This checks if the role directly is admin/user or inherits from admin/user
   */
  async getEffectiveParentRole(role) {
    try {
      // If role is directly admin or user, return it
      if (role === 'admin' || role === 'user') {
        return role;
      }

      // Get all roles that this role inherits from (including transitive)
      const inheritedRoles = await this.rbacEnforcer.getRolesForUser(role);

      // Check if any inherited role is admin or user
      if (inheritedRoles.includes('admin')) {
        return 'admin';
      }
      if (inheritedRoles.includes('user')) {
        return 'user';
      }

      // If no parent role found, return null
      return null;
    } catch (error) {
      logger.error('Error getting effective parent role:', error);
      return null;
    }
  }
  async assignUserRole(userId, role) {
    try {
      const success = await this.rbacEnforcer.addGroupingPolicy(userId.toString(), role);
      await this.safePersistPolicy();
      this.clearCache();
      await database.logAction('ASSIGN_USER_ROLE', userId, role, {
        success,
        type: 'user_role_assignment'
      });
      return success;
    } catch (error) {
      logger.error('Error assigning user role:', error);
      return false;
    }
  }
  async removeUserRole(userId, role) {
    try {
      const success = await this.rbacEnforcer.removeGroupingPolicy(userId.toString(), role);
      await this.safePersistPolicy();
      this.clearCache();
      await database.logAction('REMOVE_USER_ROLE', userId, role, {
        success,
        type: 'user_role_removal'
      });
      return success;
    } catch (error) {
      logger.error('Error removing user role:', error);
      return false;
    }
  }

  // Permission Management
  async addPermission(subject, object, action, effect = 'allow') {
    try {
      const success = await this.rbacEnforcer.addPolicy(subject, object, action, effect);
      await this.safePersistPolicy();
      this.clearCache();
      await database.logAction('ADD_PERMISSION', subject, object, {
        action,
        effect,
        success,
        type: 'permission_grant'
      });
      return success;
    } catch (error) {
      logger.error('Error adding permission:', error);
      return false;
    }
  }
  async removePermission(subject, object, action) {
    try {
      const success = await this.rbacEnforcer.removePolicy(subject, object, action);
      await this.safePersistPolicy();
      this.clearCache();
      await database.logAction('REMOVE_PERMISSION', subject, object, {
        action,
        success,
        type: 'permission_revoke'
      });
      return success;
    } catch (error) {
      logger.error('Error removing permission:', error);
      return false;
    }
  }
  async getPermissionsForRole(role) {
    try {
      return await this.rbacEnforcer.getPermissionsForUser(role);
    } catch (error) {
      logger.error('Error getting permissions for role:', error);
      return [];
    }
  }
  async getAllRoles(filters = {}) {
    try {
      // Get roles from database with extended information
      const dbRoles = await database.getAllRoles(filters);
      const roleIds = dbRoles.map(r => r.id).filter(id => id != null);
      const permissionIdsByRoleId = await database.listPermissionIdsByRoleIds(roleIds);

      // Also get roles from Casbin enforcer for backward compatibility
      const allSubjects = await this.rbacEnforcer.getAllSubjects();
      const casbinRoles = allSubjects.filter(subject => isNaN(subject));

      // Merge database roles with Casbin roles
      const roleMap = new Map();

      // Add database roles first (they have extended information)
      dbRoles.forEach(role => {
        roleMap.set(role.role_name, {
          id: role.id,
          name: role.role_name,
          product: role.product,
          // This will now be an array
          status: role.status,
          description: role.description,
          created_at: role.created_at,
          updated_at: role.updated_at,
          permission_ids: permissionIdsByRoleId.get(role.id) || []
        });
      });

      // Add any Casbin roles that don't exist in database
      casbinRoles.forEach(roleName => {
        if (!roleMap.has(roleName)) {
          roleMap.set(roleName, {
            id: null,
            name: roleName,
            product: null,
            // Default to null for legacy roles
            status: 'active',
            // Default status for legacy roles
            description: null,
            created_at: null,
            updated_at: null,
            permission_ids: []
          });
        }
      });
      return Array.from(roleMap.values());
    } catch (error) {
      logger.error('Error getting all roles:', error);
      return [];
    }
  }
  async dropdownRoles(filters = {}) {
    try {
      // const allRoles = await database.getAllRoles(filters);
      // // Only return 'user' and 'admin' roles
      // const parentRoles = allRoles.filter(role => 
      //   role.role_name === 'user' || role.role_name === 'admin'
      // );
      // console.log('parentRoles', parentRoles);
      return [{
        "role_name": "user"
      }, {
        "role_name": "admin"
      }, {
        "role_name": "super_admin"
      }, {
        "role_name": "super_user"
      }];
    } catch (error) {
      logger.error('Error getting                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     :', error);
      return [];
    }
  }
  async updateRole(roleName, updates) {
    try {
      logger.info(`Updating role: ${roleName} with updates:`, updates);
      const catalogPermissionIds = updates.permission_ids !== undefined ? updates.permission_ids : updates.perm_ids !== undefined ? updates.perm_ids : updates.permissionIds !== undefined ? updates.permissionIds : updates.permIds !== undefined ? updates.permIds : undefined;
      delete updates.permission_ids;
      delete updates.perm_ids;
      delete updates.permissionIds;
      delete updates.permIds;
      if (catalogPermissionIds !== undefined) {
        const dbRowEarly = await database.getRole(roleName);
        if (!dbRowEarly) {
          logger.error(`Cannot set catalog permissions: role ${roleName} not in database`);
          return false;
        }
        for (const permId of catalogPermissionIds) {
          const perm = await database.getPermissionById(permId);
          if (!perm) {
            logger.error(`Unknown permission id when updating role ${roleName}: ${permId}`);
            return false;
          }
        }
      }

      // Validate status if provided
      if (updates.status && !['active', 'inactive'].includes(updates.status)) {
        logger.error('Invalid status parameter. Must be "active" or "inactive":', updates.status);
        return false;
      }

      // Handle inherited role changes
      if (updates.inheritedRole !== undefined) {
        const success = await this.updateRoleInheritance(roleName, updates.inheritedRole);
        if (!success) {
          logger.error(`Failed to update role inheritance for ${roleName}`);
          return false;
        }
        // Remove inheritedRole from updates to avoid database update
        delete updates.inheritedRole;
      }

      // Update in database (only if there are other fields to update)
      if (Object.keys(updates).length > 0) {
        const updatedRole = await database.updateRole(roleName, updates);
        if (!updatedRole) {
          logger.error(`Role ${roleName} not found in database`);
          return false;
        }
      }
      if (catalogPermissionIds !== undefined) {
        const dbRow = await database.getRole(roleName);
        if (!dbRow) {
          logger.error(`Cannot set catalog permissions: role ${roleName} not in database`);
          return false;
        }
        let permIdsToSync = catalogPermissionIds;
        if (String(roleName || '').trim().toLowerCase().replace(/_/g, '-') === 'tbiam-admin') {
          permIdsToSync = await this.mergeTbiamAdminRequiredPermissionIds(catalogPermissionIds);
        }
        const sync = await this.replaceCatalogPermissionsForRole(dbRow.id, permIdsToSync);
        if (!sync.ok) {
          if (sync.error === 'PERMISSION_NOT_FOUND') {
            logger.error(`Unknown permission id when updating role ${roleName}: ${sync.permId}`);
          }
          return false;
        }
      }

      // Log the action
      await database.logAction('UPDATE_ROLE', roleName, null, {
        updates,
        catalogPermissionIds: catalogPermissionIds !== undefined ? catalogPermissionIds : undefined,
        catalogPermissionIdsSynced: catalogPermissionIds !== undefined,
        type: 'role_update'
      });
      logger.info(`Role ${roleName} updated successfully`);
      return true;
    } catch (error) {
      logger.error('Error updating role:', error);
      return false;
    }
  }
  async activateRole(roleName) {
    try {
      logger.info(`Activating role: ${roleName}`);
      const success = await this.updateRole(roleName, {
        status: 'active'
      });
      if (success) {
        logger.info(`Role ${roleName} activated successfully`);
      }
      return success;
    } catch (error) {
      logger.error('Error activating role:', error);
      return false;
    }
  }
  async deactivateRole(roleName) {
    try {
      logger.info(`Deactivating role: ${roleName}`);
      const success = await this.updateRole(roleName, {
        status: 'inactive'
      });
      if (success) {
        logger.info(`Role ${roleName} deactivated successfully`);
      }
      return success;
    } catch (error) {
      logger.error('Error deactivating role:', error);
      return false;
    }
  }
  async updateRoleInheritance(roleName, newInheritedRole) {
    try {
      logger.info(`Updating role inheritance: ${roleName} -> ${newInheritedRole}`);

      // Check if the role exists
      const existingRole = await this.getRole(roleName);
      if (!existingRole) {
        logger.error(`Role ${roleName} not found`);
        return false;
      }

      // If newInheritedRole is null or empty, remove inheritance
      if (!newInheritedRole) {
        // Remove all existing inheritance relationships for this role
        const success = await this.rbacEnforcer.removeFilteredGroupingPolicy(0, roleName);
        logger.info(`Removed inheritance for role ${roleName}, success: ${success}`);
        return true;
      }

      // Check if the inherited role exists
      const inheritedRoleExists = await this.getRole(newInheritedRole);
      if (!inheritedRoleExists) {
        logger.error(`Inherited role ${newInheritedRole} not found`);
        return false;
      }

      // Remove existing inheritance relationships for this role
      await this.rbacEnforcer.removeFilteredGroupingPolicy(0, roleName);

      // Add new inheritance relationship
      const success = await this.rbacEnforcer.addGroupingPolicy(roleName, newInheritedRole);
      if (success) {
        // Persist the change
        const adapter = this.rbacEnforcer.getAdapter();
        if (adapter && typeof adapter.addRoleInheritance === 'function') {
          await adapter.addRoleInheritance(roleName, newInheritedRole);
        } else if (adapter && typeof adapter.addPolicy === 'function') {
          await adapter.addPolicy('g', 'g', [roleName, newInheritedRole]);
        }

        // Log the action
        await database.logAction('UPDATE_ROLE_INHERITANCE', roleName, newInheritedRole, {
          type: 'role_inheritance_update'
        });
        logger.info(`Role inheritance updated: ${roleName} -> ${newInheritedRole}`);
        return true;
      } else {
        logger.error(`Failed to add role inheritance: ${roleName} -> ${newInheritedRole}`);
        return false;
      }
    } catch (error) {
      logger.error('Error updating role inheritance:', error);
      return false;
    }
  }
  async getRole(roleName) {
    try {
      const role = await database.getRole(roleName);
      if (!role) {
        // Check if role exists in Casbin but not in database (legacy role)
        const allSubjects = await this.rbacEnforcer.getAllSubjects();
        if (allSubjects.includes(roleName)) {
          return {
            name: roleName,
            product: null,
            status: 'active',
            description: null,
            created_at: null,
            updated_at: null,
            permission_ids: []
          };
        }
        return null;
      }
      const permRows = await database.listPermissionsForRole(role.id);
      return {
        id: role.id,
        name: role.role_name,
        product: role.product,
        status: role.status,
        description: role.description,
        created_at: role.created_at,
        updated_at: role.updated_at,
        permission_ids: permRows.map(p => p.id)
      };
    } catch (error) {
      logger.error('Error getting role:', error);
      return null;
    }
  }

  // Policy Management
  async getAllPolicies() {
    try {
      return {
        rbac: {
          policies: await this.rbacEnforcer.getPolicy(),
          grouping: await this.rbacEnforcer.getGroupingPolicy()
        },
        abac: {
          policies: await this.abacEnforcer.getPolicy()
        }
      };
    } catch (error) {
      logger.error('Error getting all policies:', error);
      return {
        rbac: {
          policies: [],
          grouping: []
        },
        abac: {
          policies: []
        }
      };
    }
  }

  // Database and audit methods
  async getAuditLogs(limit = 100, offset = 0, filters = {}) {
    try {
      return await database.getAuditLogs(limit, offset, filters);
    } catch (error) {
      logger.error('Error getting audit logs:', error);
      return [];
    }
  }
  async getDatabaseStats() {
    try {
      const connectionInfo = database.getConnectionInfo();
      const rbacPolicyCount = await this.rbacEnforcer.getAdapter().getPolicyCount();
      const abacPolicyCount = await this.abacEnforcer.getAdapter().getPolicyCount();
      return {
        connection: connectionInfo,
        policies: {
          rbac: rbacPolicyCount,
          abac: abacPolicyCount,
          total: rbacPolicyCount + abacPolicyCount
        }
      };
    } catch (error) {
      logger.error('Error getting database stats:', error);
      return null;
    }
  }

  // Utility methods
  clearCache() {
    this.cache.flushAll();
    logger.debug('Authorization cache cleared');
  }
  getCacheStats() {
    return this.cache.getStats();
  }
  isHealthy() {
    return this.isInitialized && this.rbacEnforcer !== null && this.abacEnforcer !== null && database.isConnected;
  }

  // Batch operations for performance
  async checkBulkPermissions(requests) {
    const results = await Promise.all(requests.map(async request => {
      const {
        subject,
        object,
        action,
        type = 'rbac',
        environment = {}
      } = request;
      let authorized = false;
      try {
        if (type === 'rbac') {
          authorized = await this.enforceRBAC(subject, object, action, environment);
        } else if (type === 'abac') {
          authorized = await this.enforceABAC(subject, object, action, environment);
        }
      } catch (error) {
        logger.error(`Bulk permission check error for ${subject}:`, error);
      }
      return _objectSpread(_objectSpread({}, request), {}, {
        authorized,
        timestamp: new Date().toISOString()
      });
    }));
    return results;
  }
  async insertPoliciesDirectly(roleHierarchy, permissions) {
    try {
      logger.info('Inserting policies directly into database...');

      // Insert role hierarchy
      for (const [role, inheritedRole] of roleHierarchy) {
        await database.query('INSERT INTO casbin_rule (ptype, v0, v1) VALUES ($1, $2, $3)', ['g', role, inheritedRole], {
          isWrite: true
        });
      }

      // Insert permissions
      for (const [subject, object, action, effect] of permissions) {
        await database.query('INSERT INTO casbin_rule (ptype, v0, v1, v2, v3) VALUES ($1, $2, $3, $4, $5)', ['p', subject, object, action, effect], {
          isWrite: true
        });
      }
      logger.info('Policies inserted directly into database successfully');
    } catch (error) {
      logger.error('Error inserting policies directly:', error);
      throw error;
    }
  }
  async safeSavePolicy() {
    try {
      // Check if the enforcer is in a filtered state
      const adapter = this.rbacEnforcer.getAdapter();
      if (adapter && typeof adapter.isFiltered === 'function') {
        try {
          const isFiltered = await adapter.isFiltered();
          if (isFiltered) {
            logger.warn('Enforcer is in filtered state, resetting and reloading policies');

            // Reset the filtered state
            if (adapter.resetFilteredState && typeof adapter.resetFilteredState === 'function') {
              await adapter.resetFilteredState();
            }

            // Reload policies from database to ensure clean state
            await this.rbacEnforcer.loadPolicy();
            logger.info('Filtered state reset and policies reloaded');
          }
        } catch (filterCheckError) {
          logger.warn('Could not check filtered state, proceeding with save:', filterCheckError.message);
        }
      }

      // Now try to save
      await this.rbacEnforcer.savePolicy();
      logger.debug('Policies saved successfully');
    } catch (error) {
      logger.error('Error saving policies with enforcer, trying to reload policies to reset state:', error);

      // If saving fails, try to reload policies to reset any corrupted state
      try {
        await this.rbacEnforcer.loadPolicy();
        logger.info('Policies reloaded after save failure');
      } catch (reloadError) {
        logger.error('Failed to reload policies after save failure:', reloadError);
        throw error; // Re-throw the original error
      }
    }
  }

  // Safe policy persistence method that avoids filtered policy issues
  async safePersistPolicy() {
    try {
      const adapter = this.rbacEnforcer.getAdapter();

      // If we have a custom adapter with direct database access, use it
      if (adapter && typeof adapter.persistPolicy === 'function') {
        await adapter.persistPolicy();
        logger.debug('Policy persisted through adapter successfully');
        return;
      }

      // Otherwise, try the standard save method
      await this.safeSavePolicy();
    } catch (error) {
      logger.error('Error persisting policy:', error);
      // Try to reload policies to reset state
      try {
        await this.rbacEnforcer.loadPolicy();
        logger.info('Policies reloaded after persistence failure');
      } catch (reloadError) {
        logger.error('Failed to reload policies after persistence failure:', reloadError);
        throw error;
      }
    }
  }

  // Method to safely reload policies and reset enforcer state
  async safeReloadPolicies() {
    try {
      logger.info('Safely reloading policies and resetting enforcer state...');
      const adapter = this.rbacEnforcer.getAdapter();
      if (adapter && typeof adapter.resetFilteredState === 'function') {
        await adapter.resetFilteredState();
        logger.debug('Adapter filtered state reset');
      }
      await this.rbacEnforcer.loadPolicy();
      logger.info('Policies reloaded successfully');

      // Clear cache after reload
      this.clearCache();
      return true;
    } catch (error) {
      logger.error('Error during safe policy reload:', error);
      return false;
    }
  }

  // Method to check and fix enforcer state before operations
  async ensureCleanEnforcerState() {
    try {
      logger.debug('Checking enforcer state...');
      const adapter = this.rbacEnforcer.getAdapter();
      if (adapter && typeof adapter.isFiltered === 'function') {
        const isFiltered = await adapter.isFiltered();
        if (isFiltered) {
          logger.warn('Enforcer is in filtered state, fixing...');
          await this.safeReloadPolicies();
          return true;
        }
      }
      logger.debug('Enforcer state is clean');
      return true;
    } catch (error) {
      logger.warn('Could not check enforcer state:', error.message);
      return false;
    }
  }
}
module.exports = new AuthorizationService();

/***/ },

/***/ 979
(module) {



class ApiError extends Error {
  constructor(statusCode, message, isOperational = true, stack = '') {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = isOperational;
    this.timestamp = new Date().toISOString();
    if (stack) {
      this.stack = stack;
    } else {
      Error.captureStackTrace(this, this.constructor);
    }
  }
}
module.exports = ApiError;

/***/ },

/***/ 350
(module) {



class ApiResponse {
  constructor(statusCode, data = null, message = 'Success', success = null) {
    this.statusCode = statusCode;
    this.data = data;
    this.message = message;
    this.success = success ?? statusCode < 400;
    this.timestamp = new Date().toISOString();
  }
}
module.exports = ApiResponse;

/***/ },

/***/ 920
(module) {



const catchAsync = fn => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(err => next(err));
};
module.exports = catchAsync;

/***/ },

/***/ 893
(module, __unused_webpack_exports, __webpack_require__) {



const winston = __webpack_require__(124);
const path = __webpack_require__(928);

// Load environment variables directly from .env
(__webpack_require__(818).config)();

// Create logs directory if it doesn't exist
const fs = __webpack_require__(896);
const logFile = process.env.LOG_FILE || 'logs/auth-service.log';
const logDir = path.dirname(logFile);
if (!fs.existsSync(logDir)) {
  fs.mkdirSync(logDir, {
    recursive: true
  });
}
const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(winston.format.timestamp({
    format: 'YYYY-MM-DD HH:mm:ss'
  }), winston.format.errors({
    stack: true
  }), winston.format.json()),
  defaultMeta: {
    service: 'rbac-authorization-service'
  },
  transports: [new winston.transports.File({
    filename: logFile,
    level: 'info'
  }), new winston.transports.File({
    filename: path.join(logDir, 'error.log'),
    level: 'error'
  })]
});

// Console logging toggle (works even in production)
// Set LOG_TO_CONSOLE=true in .env to always see logs in terminal
const shouldLogToConsole = ("true" || 0).toLowerCase() === 'true';
if (shouldLogToConsole) {
  logger.add(new winston.transports.Console({
    level: process.env.LOG_LEVEL || 'info',
    format: winston.format.combine(winston.format.colorize(), winston.format.printf(info => {
      const base = `${info.timestamp || new Date().toISOString()} ${info.level}`;
      const message = typeof info.message === 'string' ? info.message : JSON.stringify(info.message);
      return `${base}: ${message}`;
    }))
  }));
}
module.exports = logger;

/***/ },

/***/ 166
(module) {

module.exports = require("casbin");

/***/ },

/***/ 174
(module) {

module.exports = require("compression");

/***/ },

/***/ 577
(module) {

module.exports = require("cors");

/***/ },

/***/ 818
(module) {

module.exports = require("dotenv");

/***/ },

/***/ 261
(module) {

module.exports = require("events");

/***/ },

/***/ 252
(module) {

module.exports = require("express");

/***/ },

/***/ 763
(module) {

module.exports = require("express-rate-limit");

/***/ },

/***/ 975
(module) {

module.exports = require("express-validator");

/***/ },

/***/ 525
(module) {

module.exports = require("helmet");

/***/ },

/***/ 773
(module) {

module.exports = require("http-status");

/***/ },

/***/ 829
(module) {

module.exports = require("jsonwebtoken");

/***/ },

/***/ 96
(module) {

module.exports = require("morgan");

/***/ },

/***/ 11
(module) {

module.exports = require("node-cache");

/***/ },

/***/ 449
(module) {

module.exports = require("pg");

/***/ },

/***/ 124
(module) {

module.exports = require("winston");

/***/ },

/***/ 896
(module) {

module.exports = require("fs");

/***/ },

/***/ 611
(module) {

module.exports = require("http");

/***/ },

/***/ 692
(module) {

module.exports = require("https");

/***/ },

/***/ 928
(module) {

module.exports = require("path");

/***/ }

/******/ 	});
/************************************************************************/
/******/ 	// The module cache
/******/ 	var __webpack_module_cache__ = {};
/******/ 	
/******/ 	// The require function
/******/ 	function __webpack_require__(moduleId) {
/******/ 		// Check if module is in cache
/******/ 		var cachedModule = __webpack_module_cache__[moduleId];
/******/ 		if (cachedModule !== undefined) {
/******/ 			return cachedModule.exports;
/******/ 		}
/******/ 		// Create a new module (and put it into the cache)
/******/ 		var module = __webpack_module_cache__[moduleId] = {
/******/ 			id: moduleId,
/******/ 			loaded: false,
/******/ 			exports: {}
/******/ 		};
/******/ 	
/******/ 		// Execute the module function
/******/ 		__webpack_modules__[moduleId](module, module.exports, __webpack_require__);
/******/ 	
/******/ 		// Flag the module as loaded
/******/ 		module.loaded = true;
/******/ 	
/******/ 		// Return the exports of the module
/******/ 		return module.exports;
/******/ 	}
/******/ 	
/******/ 	// expose the module cache
/******/ 	__webpack_require__.c = __webpack_module_cache__;
/******/ 	
/************************************************************************/
/******/ 	/* webpack/runtime/node module decorator */
/******/ 	(() => {
/******/ 		__webpack_require__.nmd = (module) => {
/******/ 			module.paths = [];
/******/ 			if (!module.children) module.children = [];
/******/ 			return module;
/******/ 		};
/******/ 	})();
/******/ 	
/************************************************************************/
/******/ 	
/******/ 	// module cache are used so entry inlining is disabled
/******/ 	// startup
/******/ 	// Load entry module and return exports
/******/ 	var __webpack_exports__ = __webpack_require__(__webpack_require__.s = 571);
/******/ 	module.exports = __webpack_exports__;
/******/ 	
/******/ })()
;
//# sourceMappingURL=bundle.js.map