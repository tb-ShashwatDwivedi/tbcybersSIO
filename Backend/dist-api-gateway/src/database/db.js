const { Pool } = require('pg');
// const console = require('./console');
const { getPrimaryDatabase, getSecondaryDatabase, updatePrimaryAndSecondary } = require('../config/ha_config');


// Initialize database connections
const initializeDatabase = async () => {
  try {
    primaryPool = await getPrimaryDatabase();
    secondaryPool = await getSecondaryDatabase();
    console.info('Database connections initialized successfully');
  } catch (error) {
    console.error('Error initializing database connections:', error);

  }
};


let cnt = 0;
const createTableQueries = [
  // Enable pgcrypto (for gen_random_uuid)
  `CREATE EXTENSION IF NOT EXISTS pgcrypto;`,

  // Users table
  `CREATE TABLE IF NOT EXISTS users (
   user_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
   user_name VARCHAR(50) NOT NULL,
   user_email VARCHAR(100) UNIQUE NOT NULL,
   user_contact VARCHAR(20),
   user_active_status BOOLEAN DEFAULT false,
   updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
   first_name VARCHAR(100),
   last_name VARCHAR(100),
   is_deleted BOOLEAN DEFAULT false,
   password VARCHAR(255),  -- ✅ Remove NOT NULL constraint
   keycloak_id VARCHAR(255) UNIQUE,
   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
 );`,

//  `CREATE TABLE IF NOT EXISTS roles (
//           id SERIAL PRIMARY KEY,
//           role_name VARCHAR(255) UNIQUE NOT NULL,
//           product JSONB,
//           status VARCHAR(50) DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
//           description TEXT,
//           created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
//           updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
//         );`,
  // Add keycloak_id and admin_id columns to existing users table if they don't exist
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS keycloak_id VARCHAR(255) UNIQUE;`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS admin_id UUID;`,

  // Make password column nullable for existing users table
  `ALTER TABLE users ALTER COLUMN password DROP NOT NULL;`,

  // LDAP integration columns
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS ldap_dn VARCHAR(512);`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS ldap_provider_id VARCHAR(64);`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS department VARCHAR(255);`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS designation VARCHAR(255);`,
  `CREATE INDEX IF NOT EXISTS idx_users_ldap_dn ON users (ldap_dn) WHERE ldap_dn IS NOT NULL;`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_users_ldap_provider_dn ON users (ldap_provider_id, ldap_dn) WHERE ldap_provider_id IS NOT NULL AND ldap_dn IS NOT NULL;`,

  // Roles
  `CREATE TABLE IF NOT EXISTS roles (
   role_id SERIAL PRIMARY KEY,
   role_name VARCHAR(50) UNIQUE NOT NULL
 );`,

  `CREATE TABLE IF NOT EXISTS user_roles (
 user_id UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
 role_id INT NOT NULL REFERENCES roles(role_id) ON DELETE CASCADE,
 PRIMARY KEY (user_id, role_id)
);
`,
  // Role groups
  `CREATE TABLE IF NOT EXISTS role_groups (
   group_id SERIAL PRIMARY KEY,
   group_name VARCHAR(100) UNIQUE NOT NULL,
   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
 );`,
  `ALTER TABLE role_groups ADD COLUMN IF NOT EXISTS ldap_dn VARCHAR(512);`,
  `ALTER TABLE role_groups ADD COLUMN IF NOT EXISTS ldap_provider_id VARCHAR(64);`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_role_groups_ldap_provider_name ON role_groups (ldap_provider_id, group_name) WHERE ldap_provider_id IS NOT NULL;`,

  // LDAP sync audit trail
  `CREATE TABLE IF NOT EXISTS ldap_sync_audit (
   audit_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
   sync_type VARCHAR(32) NOT NULL,
   ldap_provider_id VARCHAR(64),
   triggered_by VARCHAR(100) DEFAULT 'api',
   status VARCHAR(32) NOT NULL DEFAULT 'running',
   records_processed INT DEFAULT 0,
   records_created INT DEFAULT 0,
   records_updated INT DEFAULT 0,
   records_deactivated INT DEFAULT 0,
   error_message TEXT,
   started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
   completed_at TIMESTAMP
 );`,

  // Mapping roles to groups
  `CREATE TABLE IF NOT EXISTS role_group_mappings (
   id SERIAL PRIMARY KEY,
   group_id INT NOT NULL REFERENCES role_groups(group_id) ON DELETE CASCADE,
   role_id INT NOT NULL REFERENCES roles(role_id) ON DELETE CASCADE,
   UNIQUE (group_id, role_id)
 );`,

  // User ↔ Role groups
  `CREATE TABLE IF NOT EXISTS user_role_groups (
   id SERIAL PRIMARY KEY,
   user_id UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
   group_id INT NOT NULL REFERENCES role_groups(group_id) ON DELETE CASCADE,
   UNIQUE (user_id, group_id)
 );`,


  // Products
  `CREATE TABLE IF NOT EXISTS products (
   product_id INT NOT NULL PRIMARY KEY,
   name VARCHAR(100) NOT NULL,
   description TEXT,
   supports_user_limits BOOLEAN DEFAULT true,
   supports_asset_limits BOOLEAN DEFAULT true,
   current_users INT DEFAULT 0,
   current_assets INT DEFAULT 0,
   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
 );`,

  // Licenses

  //   `CREATE TABLE IF NOT EXISTS licenses (

  //     license_id SERIAL PRIMARY KEY,

  //     -- Ownership
  //     user_id UUID REFERENCES users(user_id) ON DELETE CASCADE,
  //     product_id INT REFERENCES products(product_id) ON DELETE CASCADE,

  //     -- License Identity
  //     license_key VARCHAR(150) UNIQUE NOT NULL,

  //     -- Validity Period
  //     start_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  //     end_date TIMESTAMP NOT NULL,

  //     -- Grace Configuration
  //     grace_days INT DEFAULT 7,
  //     grace_end_date TIMESTAMP GENERATED ALWAYS AS 
  //         (end_date + (grace_days || ' days')::INTERVAL) STORED,

  //     -- Status
  //     status VARCHAR(20) DEFAULT 'issued'
  //         CHECK (status IN ('issued','active','validated','expired','revoked')),

  //     -- Enforcement Mode
  //     enforcement_mode VARCHAR(10) DEFAULT 'hard'
  //         CHECK (enforcement_mode IN ('soft','hard')),

  //     -- Limits
  //     max_users INT,
  //     max_assets INT,
  //     eps_value INT DEFAULT 0,
  //     storage_value NUMERIC(12,2) DEFAULT 0,

  //     -- Renewal & Revocation
  //     renewal_count INT DEFAULT 0,
  //     revoked_reason TEXT,

  //     -- Notification Tracking
  //     warning_sent BOOLEAN DEFAULT FALSE,
  //     expiry_notified BOOLEAN DEFAULT FALSE,
  //     closure_notified BOOLEAN DEFAULT FALSE,
  //     last_notification_sent_at TIMESTAMP,

  //     -- Flexible Metadata
  //     metadata JSONB DEFAULT '{}'::jsonb,

  //     -- Audit Fields
  //     created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  //     updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP

  // );`,
  //   `CREATE TABLE IF NOT EXISTS licenses (
  //    license_id SERIAL PRIMARY KEY,
  //    user_id UUID REFERENCES users(user_id) ON DELETE CASCADE,
  //    product_id INT REFERENCES products(product_id) ON DELETE CASCADE,
  //    license_key VARCHAR(100) UNIQUE NOT NULL,
  //    start_date DATE DEFAULT CURRENT_DATE,
  //    end_date DATE,
  //    status VARCHAR(20) DEFAULT 'issued' CHECK (status IN ('issued','active','validated','expired','revoked')),
  //    renewal_count INT DEFAULT 0,
  //    revoked_reason TEXT,
  //    max_users INT,
  //    max_assets INT,
  //    asset_scope TEXT,
  //    enforcement_mode TEXT DEFAULT 'hard',
  //    metadata JSONB DEFAULT '{}'::jsonb,
  //    eps_value INT DEFAULT 0,
  //    storage_value NUMERIC(10,2) DEFAULT 0,

  //    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  //    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  //  );`,





  // Password history
  `CREATE TABLE IF NOT EXISTS user_password_history (
   id SERIAL PRIMARY KEY,
   user_id UUID REFERENCES users(user_id) ON DELETE CASCADE,
   password_hash TEXT NOT NULL,
   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
 );`,

  // Password policy
  `CREATE TABLE IF NOT EXISTS password_policy (
   id SERIAL PRIMARY KEY,
   expire_days INT DEFAULT 365,
   min_length INT DEFAULT 8,
   max_length INT DEFAULT 64,
   min_uppercase INT DEFAULT 1,
   min_lowercase INT DEFAULT 1,
   min_digits INT DEFAULT 1,
   min_special INT DEFAULT 1,
   not_recently_used INT DEFAULT 3,
   not_recent_days INT DEFAULT 30,
   not_email BOOLEAN DEFAULT TRUE,
   not_username BOOLEAN DEFAULT TRUE,
   contains_username BOOLEAN DEFAULT FALSE,
   max_auth_age INT DEFAULT 300,
   hashing_algorithm VARCHAR(20) DEFAULT 'argon2'
 );`,

  // Security settings
  `CREATE TABLE IF NOT EXISTS security_settings (
   id SERIAL PRIMARY KEY,
   setting_name VARCHAR(100) UNIQUE NOT NULL,
   setting_value TEXT NOT NULL,
   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
   updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
 );`,
 `INSERT INTO products (product_id, name, description) VALUES
(1, 'tbSIEM', 'SIEM Product'),
(2, 'tbSYSLOG', 'Syslog Management'),
(3, 'tbUEBA', 'User Behavior Analytics'),
(4, 'tbSOAR', 'Security Orchestration'),
(5, 'tbVA', 'Vulnerability Assessment'),
(6, 'tbIAM', 'Identity Access Management'),
(7, 'tbNAC', 'Network Access Control'),
(8, 'tbPATCH', 'Patch Management'),
(9, 'tbPAM', 'Privileged Access Management')
ON CONFLICT (product_id) DO NOTHING;`,

  // i18n translations
  `CREATE TABLE IF NOT EXISTS translations (
   id SERIAL PRIMARY KEY,
   language_code VARCHAR(10) NOT NULL,
   key VARCHAR(100) NOT NULL,
   value TEXT NOT NULL
 );`,

  // WebAuthn credentials
  `CREATE TABLE IF NOT EXISTS user_credentials (
   cred_id TEXT PRIMARY KEY,
   user_email TEXT NOT NULL REFERENCES users(user_email),
   public_key TEXT NOT NULL,
   counter BIGINT DEFAULT 0,
   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
 );`,

  // Audit logs
  `CREATE TABLE IF NOT EXISTS audit_logs (
   id SERIAL PRIMARY KEY,
   user_id UUID NULL,
   action VARCHAR(100) NOT NULL,
   details JSONB,
   ip_address VARCHAR(100),
   user_agent TEXT,
   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
 );`,

  // Drop legacy logs if exists
  `DROP TABLE IF EXISTS logs;`,

  // Service accounts
  `CREATE TABLE IF NOT EXISTS service_accounts (
   service_account_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
   name VARCHAR(100) NOT NULL,
   description TEXT,
   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
   created_by UUID REFERENCES users(user_id)
 );`,

  // API keys
  `CREATE TABLE IF NOT EXISTS api_keys (
   api_key_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
   service_account_id UUID REFERENCES service_accounts(service_account_id) ON DELETE CASCADE,
   key_hash TEXT NOT NULL,
   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
   expires_at TIMESTAMP,
   last_used_at TIMESTAMP,
   is_active BOOLEAN DEFAULT true
 );`,

  `ALTER TABLE products
  ADD COLUMN IF NOT EXISTS supports_user_limits BOOLEAN DEFAULT true,
  ADD COLUMN IF NOT EXISTS supports_asset_limits BOOLEAN DEFAULT true;`,

  `ALTER TABLE products
  ADD COLUMN IF NOT EXISTS current_users INT DEFAULT 0,
  ADD COLUMN IF NOT EXISTS current_assets INT DEFAULT 0;`,

//   `CREATE TABLE IF NOT EXISTS licenses (

//   license_id SERIAL PRIMARY KEY,

//   -- Ownership
//   user_id UUID REFERENCES users(user_id) ON DELETE CASCADE,
//   product_id INT REFERENCES products(product_id) ON DELETE CASCADE,

//   -- License Identity
//   license_key VARCHAR(150) UNIQUE NOT NULL,

//   -- Validity Period
//   start_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
//   end_date TIMESTAMP NOT NULL,

//   -- Status
//   status VARCHAR(20) DEFAULT 'issued'
//       CHECK (status IN ('issued','active','validated','expired','revoked')),

//   -- Renewal & Revocation
//   renewal_count INT DEFAULT 0,
//   revoked_reason TEXT,

//   -- Audit Fields
//   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
//   updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
// );`,

//   `ALTER TABLE licenses
//  ADD COLUMN IF NOT EXISTS max_users INT,
//  ADD COLUMN IF NOT EXISTS max_assets INT,
//  ADD COLUMN IF NOT EXISTS asset_scope TEXT,
//  ADD COLUMN IF NOT EXISTS enforcement_mode TEXT DEFAULT 'hard',
//  ADD COLUMN IF NOT EXISTS metadata JSONB DEFAULT '{}'::jsonb,

//  ADD COLUMN IF NOT EXISTS grace_days INT DEFAULT 7,

//  ADD COLUMN IF NOT EXISTS grace_end_date TIMESTAMP GENERATED ALWAYS AS
//  (end_date + make_interval(days => grace_days)) STORED,

//  ADD COLUMN IF NOT EXISTS eps_value INT DEFAULT 0,
//  ADD COLUMN IF NOT EXISTS storage_value NUMERIC(12,2) DEFAULT 0,

//  ADD COLUMN IF NOT EXISTS warning_sent BOOLEAN DEFAULT FALSE,
//  ADD COLUMN IF NOT EXISTS expiry_notified BOOLEAN DEFAULT FALSE,
//  ADD COLUMN IF NOT EXISTS closure_notified BOOLEAN DEFAULT FALSE,
//  ADD COLUMN IF NOT EXISTS last_notification_sent_at TIMESTAMP;`,

`CREATE TABLE IF NOT EXISTS third_party_urls (
 id SERIAL PRIMARY KEY,
 name VARCHAR(100) NOT NULL UNIQUE,
 url TEXT NOT NULL,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);`,

  `CREATE TABLE IF NOT EXISTS  cybersio_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID,
    username TEXT,
    product_id TEXT NULL,
    service_name TEXT NULL, 
    method TEXT,
    endpoint TEXT,
    status_code INT,
    ip_address TEXT,
    user_agent TEXT,
    response_time_ms INT,
    metadata JSONB,
    summary TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);`,


// `CREATE TABLE IF NOT EXISTS product_licenses (
//   license_id SERIAL PRIMARY KEY,

//   product_id INT NOT NULL 
//     REFERENCES products(product_id) 
//     ON DELETE RESTRICT,

//   license_key VARCHAR(150) UNIQUE NOT NULL,
//   domain_name TEXT,

//   eps_value INT DEFAULT 0,
//   storage_value NUMERIC(12,2) DEFAULT 0,

//   enforcement_mode VARCHAR(20) DEFAULT 'hard'
//     CHECK (enforcement_mode IN ('hard', 'soft')),

//   start_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
//   end_date TIMESTAMP NOT NULL,

//   grace_days INT DEFAULT 7,

//   grace_end_date TIMESTAMP GENERATED ALWAYS AS 
//     (end_date + make_interval(days => grace_days)) STORED,

//   status VARCHAR(20) DEFAULT 'issued'
//     CHECK (status IN ('issued','active','validated','expired','revoked')),

//   metadata JSONB DEFAULT '{}'::jsonb,

//   renewal_count INT DEFAULT 0,
//   revoked_reason TEXT,

//   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
//   updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
// );`,


`CREATE TABLE IF NOT EXISTS product_licenses (
  license_id SERIAL PRIMARY KEY,

  product_id INT NOT NULL 
    REFERENCES products(product_id) 
    ON DELETE RESTRICT,

  license_key VARCHAR(150) UNIQUE NOT NULL,
  domain_name TEXT,

  eps_value INT DEFAULT 0,
  storage_value NUMERIC(12,2) DEFAULT 0,

  enforcement_mode VARCHAR(20) DEFAULT 'hard'
    CHECK (enforcement_mode IN ('hard', 'soft')),

  start_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  end_date TIMESTAMP NOT NULL,

  grace_days INT DEFAULT 7,

  -- ✅ auto calculated grace end
  grace_end_date TIMESTAMP GENERATED ALWAYS AS 
    (end_date + make_interval(days => grace_days)) STORED,

  status VARCHAR(20) DEFAULT 'issued'
    CHECK (status IN ('issued','active','validated','expired','revoked')),

  metadata JSONB DEFAULT '{}'::jsonb,

  renewal_count INT DEFAULT 0,
  revoked_reason TEXT,

  -- ✅ notification tracking (REQUIRED for your cron)
  warning_sent BOOLEAN DEFAULT FALSE,
  expiry_notified BOOLEAN DEFAULT FALSE,
  closure_notified BOOLEAN DEFAULT FALSE,

  -- ✅ prevent daily email spam
  last_grace_email_sent DATE,

  support_start_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  support_end_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);`,
`ALTER TABLE product_licenses
ADD COLUMN IF NOT EXISTS max_assets INT NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS current_assets INT NOT NULL DEFAULT 0;`
,
`CREATE TABLE IF NOT EXISTS  platform_license (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    license_key VARCHAR(150) UNIQUE NOT NULL,
    start_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    max_admins INT NOT NULL,
    current_admins INT DEFAULT 0,
    max_users INT NOT NULL,
    max_assets INT NOT NULL,
    current_users INT DEFAULT 0 NOT NULL,
    current_assets INT DEFAULT 0 NOT NULL,
    grace_days INT DEFAULT 7,
    grace_end_date TIMESTAMP GENERATED ALWAYS AS (end_date + make_interval(days => grace_days)) STORED,
    metadata JSONB DEFAULT '{}'::jsonb,
    end_date TIMESTAMP NOT NULL,
    status VARCHAR(20) DEFAULT 'issued'
      CHECK (status IN ('issued','active','validated','expired','revoked')),
    renewal_count INT DEFAULT 0,
    revoked_reason TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    enforcement_mode VARCHAR(20) DEFAULT 'hard'
);`,

`CREATE TABLE IF NOT EXISTS cybersio_assets (
  asset_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_name TEXT NOT NULL,
  user_name TEXT NOT NULL,
  ip_address INET NOT NULL,
  mac_address TEXT ,
  asset_type TEXT ,
  password TEXT NOT NULL,
  operating_system TEXT ,
  protocol TEXT ,
  last_seen_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);`,

`CREATE TABLE IF NOT EXISTS user_sessions (
   session_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

   user_id UUID NOT NULL
     REFERENCES users(user_id)
     ON DELETE CASCADE,

   jwt_id UUID UNIQUE NOT NULL,

   device_info TEXT,
   ip_address TEXT,

   refresh_token TEXT,

   is_active BOOLEAN DEFAULT TRUE,
   revoked BOOLEAN DEFAULT FALSE,

   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
   last_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
   expires_at TIMESTAMP
);`,

`CREATE INDEX IF NOT EXISTS  idx_user_sessions_user_id ON user_sessions(user_id);`,

`CREATE INDEX IF NOT EXISTS  idx_user_sessions_jwt_id ON user_sessions(jwt_id);`,

`CREATE INDEX IF NOT EXISTS idx_user_sessions_active ON user_sessions(user_id, is_active, revoked);`
];




// Database functions and triggers to be created after tables
const createFunctionsAndTriggersQueries = [];

// Initialize database functions and triggers
const initializeFunctionsAndTriggers = async () => {
  try {
    const pool = await getPrimaryDatabase(); // Always create functions/triggers on primary
    for (const [index, query] of createFunctionsAndTriggersQueries.entries()) {
      await pool.query(query);
      console.log(`Function/trigger created successfully: ${index + 1}`);
      console.info(`Function/trigger created successfully: ${index + 1}`);
    }
  } catch (error) {
    console.error(`Error creating functions/triggers:`, error);
    throw error;
  }
};

// Add this after the pool creation
const initializeTables = async () => {
  try {
    const pool = await getPrimaryDatabase(); // Always create tables on primary
    for (const [index, query] of createTableQueries.entries()) {
      const res = await pool.query(query);
      console.log(`table created successfully :  ${index}`)
      // console.info(`Table created successfully` , query );
    }
    // Initialize functions and triggers after tables are created
    //  await initializeFunctionsAndTriggers();
  } catch (error) {
    updatePrimaryAndSecondary();
    console.error(`Error creating table at`, error);

  }
};
initializeTables();
//previous query function -> 
// const query = async (text, params, options = {}) => {
//   const start = Date.now();
//   const { isWrite = false } = options;

//   try {
//     // For write operations, use primary database
//     // For read operations, use secondary database
//     const pool = isWrite ? await getPrimaryDatabase() : await getSecondaryDatabase();

//     const res = await pool.query(text, params);
//     const duration = Date.now() - start;

//     return res;
//   } catch (error) {
//     console.error('Query error', { text, error, operation: isWrite ? 'write' : 'read' });

//     // If there's an error, try to update the database connections
//     await updatePrimaryAndSecondary();

//     // Retry the query once after updating connections
//     try {
//       const pool = isWrite ? await getPrimaryDatabase() : await getSecondaryDatabase();
//       const res = await pool.query(text, params);
//       console.info('Query succeeded after connection update');
//       return res;
//     } catch (retryError) {
//       console.error('Query failed after connection update', retryError);

//     }
//   }
// };


const query = async (text, params = [], options = {}) => {
  const start = Date.now();
  const { isWrite = false } = options;

  let pool;
  let client;

  try {
    // Get connection pool
    pool = isWrite ? await getPrimaryDatabase() : await getSecondaryDatabase();

    if (!pool) {
      throw new Error('Database pool is not available');
    }

    // For large operations, use a dedicated client to avoid connection pool exhaustion
    if (Array.isArray(params) && params.length > 100) {
      client = await pool.connect();
      const res = await client.query(text, params);
      client.release();
      return res;
    }

    // Normal query flow
    const res = await pool.query(text, params);
    const duration = Date.now() - start;

    // Log slow queries
    if (duration > 1000) {
      console.warn(`Slow query detected: ${duration}ms`, {
        query: text.substring(0, 100) + '...',
        operation: isWrite ? 'write' : 'read'
      });
    }

    return res;

  } catch (error) {
    // Ensure client is released on error
    if (client) {
      client.release();
    }

    console.error('Query error', {
      text: text.substring(0, 200) + '...',
      error: error.message,
      operation: isWrite ? 'write' : 'read',
      paramCount: Array.isArray(params) ? params.length : 0
    });

    // For connection-related errors, try to refresh connections
    if (error.message.includes('too many clients') ||
      error.message.includes('connection') ||
      error.code === 'ECONNRESET') {

      console.info('Attempting to refresh database connections due to connection error');
      await updatePrimaryAndSecondary();

      // Retry the query once after updating connections
      try {
        pool = isWrite ? await getPrimaryDatabase() : await getSecondaryDatabase();
        if (!pool) {
          throw new Error('Database pool is still not available after refresh');
        }

        const res = await pool.query(text, params);
        console.info('Query succeeded after connection refresh');
        return res;
      } catch (retryError) {
        console.error('Query failed after connection refresh', {
          error: retryError.message,
          query: text.substring(0, 100) + '...'
        });
        throw retryError;
      }
    } else {
      // Re-throw non-connection errors immediately
      throw error;
    }
  }
};




const upsertData = async (tableName, data, uniqueColumns, options = {}) => {
  const columns = Object.keys(data);
  const values = Object.values(data);
  const placeholders = values.map((_, i) => `$${i + 1}`);

  try {
    // Always use primary for writes
    const pool = await getPrimaryDatabase();

    // If no uniqueColumns provided, perform insert only
    if (!uniqueColumns || uniqueColumns.length === 0) {
      const insertQuery = `
        INSERT INTO ${tableName} 
        (${columns.join(', ')}) 
        VALUES (${placeholders.join(', ')})
        RETURNING *
      `;
      const result = await pool.query(insertQuery, values);
      return result.rows[0];
    }

    // Otherwise perform upsert with conflict handling
    const insertPart = `
      INSERT INTO ${tableName} 
      (${columns.join(', ')}) 
      VALUES (${placeholders.join(', ')})
    `;

    const updatePart = `
      UPDATE SET ${columns.map((col, i) => `${col} = $${i + 1}`).join(', ')}
    `;

    const conflictPart = `
      ON CONFLICT (${uniqueColumns.join(', ')}) DO ${updatePart}
    `;

    const query = `${insertPart} ${conflictPart} RETURNING *`;
    const result = await pool.query(query, values);
    return result.rows[0];
  } catch (error) {
    console.error('Upsert error', { tableName, error });

    // If there's an error, try to update the database connections
    await updatePrimaryAndSecondary();

    // Retry the upsert once after updating connections
    try {
      const pool = await getPrimaryDatabase();
      // Retry the same operation
      return await upsertData(tableName, data, uniqueColumns, options);
    } catch (retryError) {
      console.error('Upsert failed after connection update', retryError);

    }
  }
};


const getStreamingClient = async () => {
  const pool = await getSecondaryDatabase();
  if (!pool) throw new Error('Database pool is not available');
  return pool.connect();
};

// Health check function
const checkDatabaseHealth = async () => {
  try {
    const primary = await getPrimaryDatabase();
    const secondary = await getSecondaryDatabase();

    const primaryHealth = await primary.query('SELECT 1');
    const secondaryHealth = secondary ? await secondary.query('SELECT 1') : null;

    return {
      primary: primaryHealth ? true : false,
      secondary: secondaryHealth ? true : false
    };
  } catch (error) {
    console.error('Database health check failed:', error);
    // Try to update connections on health check failure
    await updatePrimaryAndSecondary();
    return {
      primary: false,
      secondary: false
    };
  }
};

// Export functions and pools
module.exports = {
  initializeDatabase,
  initializeTables,
  query,
  upsertData,
  checkDatabaseHealth,
  getStreamingClient
};
