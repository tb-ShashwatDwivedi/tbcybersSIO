require('dotenv').config();
const { Pool } = require('pg');
const EventEmitter = require('events');
const { parsePgHosts } = require('./parsePgHosts');

const pgHosts = parsePgHosts();

console.log('pgHosts', pgHosts);

const dbConfig = {
  user: process.env.DB_USER || process.env.PGUSER,
  password: process.env.DB_PASSWORD || process.env.PGPASSWORD,
  database: process.env.DB_NAME || process.env.PGDATABASE,
  port: process.env.DB_PORT || process.env.PGPORT || 5432,
  max: 1000,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
};

const dbEventEmitter = new EventEmitter();

const createPool = (host) => {
  const pool = new Pool({ ...dbConfig, host });

  pool.on('connect', () => {
    console.log(`Connected to PostgreSQL at ${host}`);
  });

  pool.on('error', (err) => {
    console.error(`Unexpected DB error on ${host}:`, err);
    dbEventEmitter.emit('dbError', { host, error: err });
  });

  pool.on('remove', () => {
    console.log(`Client removed from pool at ${host}`);
  });

  return pool;
};

const isHealthy = async (pool) => {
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

const getDatabaseStatus = async (pool) => {
  let client;
  try {
    client = await pool.connect();
    const [recovery, version, uptime] = await Promise.all([
      client.query('SELECT pg_is_in_recovery() AS is_recovery'),
      client.query('SELECT version()'),
      client.query('SELECT pg_postmaster_start_time() AS start_time'),
    ]);

    return {
      host: pool.options.host,
      isPrimary: !recovery.rows[0].is_recovery,
      version: version.rows[0].version,
      startTime: uptime.rows[0].start_time,
      healthy: true,
    };
  } catch (err) {
    console.error(`Error getting status for host ${pool.options.host}: ${err.message}`);
    return {
      host: pool.options.host,
      isPrimary: false,
      healthy: false,
      error: err.message,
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

const isPoolUsable = (pool) => Boolean(pool && !pool.ending);

const logUnhealthyOnce = (message, detail) => {
  const now = Date.now();
  if (now - lastUnhealthyLogAt < UNHEALTHY_LOG_COOLDOWN_MS) {
    return;
  }
  lastUnhealthyLogAt = now;
  console.error(detail ? `${message} ${detail}` : message);
};

const detachPoolReferences = (pool) => {
  if (!pool) return;
  if (primaryDBPool === pool) {
    primaryDBPool = null;
  }
  replicaPools = replicaPools.filter((replica) => replica !== pool);
};

const clearDatabasePools = () => {
  primaryDBPool = null;
  replicaPools = [];
  allPools.clear();
};

const endPoolSafely = async (pool) => {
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
  if (
    /^(INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|TRUNCATE|GRANT|REVOKE|BEGIN|COMMIT|ROLLBACK|SAVEPOINT|RELEASE|LOCK)\b/i.test(
      normalized
    )
  ) {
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
    const status = healthy
      ? await getDatabaseStatus(pool)
      : { host, isPrimary: false, healthy: false, error: 'unhealthy' };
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
    const stillUsed =
      newPrimary === primaryDBPool ||
      newReplicas.some((pool) => pool === primaryDBPool);
    if (!stillUsed) {
      await endPoolSafely(primaryDBPool);
    }
  }

  for (const oldReplica of replicaPools) {
    const stillUsed =
      oldReplica === newPrimary ||
      newReplicas.some((pool) => pool === oldReplica);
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

  console.log(
    `Database roles updated. Primary: ${primaryDBPool?.options.host}, Replicas: ${replicaPools.map((pool) => pool.options.host).join(', ') || 'None'}`
  );

  dbEventEmitter.emit('statusUpdate', {
    primary: primaryDBPool?.options.host,
    secondary: replicaPools[0]?.options.host || null,
    replicas: replicaPools.map((pool) => pool.options.host),
    allStatuses: statuses,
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
  if (
    isPoolUsable(primaryDBPool) &&
    now - lastPrimaryHealthCheckAt >= PRIMARY_HEALTH_CHECK_COOLDOWN_MS
  ) {
    lastPrimaryHealthCheckAt = now;
    if (!(await isHealthy(primaryDBPool))) {
      console.warn('Primary database is unhealthy, refreshing pools...');
      primaryDBPool = null;
      replicaPools = replicaPools.filter(isPoolUsable);
      await refreshPoolsIfAllowed({ force: true });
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
  const { retries = 1 } = options;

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
  const healthyCount = statuses.filter((s) => s.healthy).length;
  const primaryCount = statuses.filter((s) => s.isPrimary && s.healthy).length;
  const replicaCount = statuses.filter((s) => !s.isPrimary && s.healthy).length;

  return {
    healthy: healthyCount > 0,
    deploymentMode: replicaCount > 0 ? 'multi' : 'single',
    configuredHosts: pgHosts.length,
    totalDatabases: statuses.length,
    healthyDatabases: healthyCount,
    primaryDatabases: primaryCount,
    replicaDatabases: replicaCount,
    statuses,
  };
};

const shouldRefreshPoolsOnError = (error) => {
  const message = String(error?.message || '');
  const code = error?.code;

  if (code === '53300') {
    return false;
  }

  if (
    message.includes('too many clients') ||
    message.includes('remaining connection slots are reserved')
  ) {
    return false;
  }

  return (
    message.includes('connection') ||
    code === 'ECONNRESET' ||
    code === '57P01' ||
    code === '08006'
  );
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
        await refreshPoolsIfAllowed({ force: true });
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
        await refreshPoolsIfAllowed({ force: true });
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
        const mode =
          replicaPools.length > 0
            ? `multi-node (${replicaPools.length} replica(s))`
            : 'single-node';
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
  isSingleNodeMode: () => pgHosts.length === 1 || replicaPools.length === 0,
};
