const { createClient } = require('redis');

const KEY_PREFIX = 'aisoc2:cache:';

let client;
let connectPromise;
let lastError;

function redisConfigured() {
  return Boolean(process.env.REDIS_URL || process.env.REDIS_HOST);
}

function redisUrl() {
  const pass = process.env.REDIS_PASSWORD || '';
  if (process.env.REDIS_URL) {
    if (!pass) return process.env.REDIS_URL;
    try {
      const u = new URL(process.env.REDIS_URL);
      // REDIS_PASSWORD wins when set (fixes URL-without-pass + separate PASSWORD)
      u.password = pass;
      return u.toString();
    } catch {
      return process.env.REDIS_URL;
    }
  }
  const host = process.env.REDIS_HOST || '127.0.0.1';
  const port = process.env.REDIS_PORT || '6379';
  if (pass) return `redis://:${encodeURIComponent(pass)}@${host}:${port}`;
  return `redis://${host}:${port}`;
}

async function getRedis() {
  if (!redisConfigured()) return null;
  if (!client) {
    client = createClient({
      url: redisUrl(),
      socket: {
        reconnectStrategy: (retries) => Math.min(retries * 100, 3000),
      },
    });
    client.on('error', (err) => {
      lastError = err.message;
      console.error('[aisoc2-redis]', err.message);
    });
    connectPromise = client.connect().catch((err) => {
      lastError = err.message;
      console.error('[aisoc2-redis] connect failed:', err.message);
      client = null;
      connectPromise = null;
      return null;
    });
  }
  const c = await connectPromise;
  return c && client?.isOpen ? client : null;
}

function cacheRedisKey(key) {
  return `${KEY_PREFIX}${key}`;
}

async function redisGetCacheEntry(key) {
  const r = await getRedis();
  if (!r) return null;
  try {
    const raw = await r.get(cacheRedisKey(key));
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (err) {
    lastError = err.message;
    return null;
  }
}

async function redisSetCacheEntry(key, entry, ttlSec) {
  const r = await getRedis();
  if (!r) return;
  try {
    const ex = Math.max(1, Math.ceil(ttlSec));
    await r.set(cacheRedisKey(key), JSON.stringify(entry), { EX: ex });
  } catch (err) {
    lastError = err.message;
    console.error('[aisoc2-redis] set', err.message);
  }
}

async function redisInvalidatePrefix(prefixOrKey) {
  const r = await getRedis();
  if (!r) return;
  const p = String(prefixOrKey || '');
  if (!p) return;
  try {
    const pattern = `${KEY_PREFIX}${p}*`;
    const batch = [];
    for await (const k of r.scanIterator({ MATCH: pattern, COUNT: 200 })) {
      batch.push(k);
      if (batch.length >= 100) {
        await r.del(batch);
        batch.length = 0;
      }
    }
    if (batch.length) await r.del(batch);
  } catch (err) {
    lastError = err.message;
    console.error('[aisoc2-redis] invalidate', err.message);
  }
}

async function redisStatus() {
  if (!redisConfigured()) {
    return { enabled: false, connected: false, backend: 'memory' };
  }
  const r = await getRedis();
  return {
    enabled: true,
    connected: Boolean(r?.isOpen),
    backend: r?.isOpen ? 'redis' : 'memory',
    lastError: lastError || undefined,
  };
}

async function closeRedis() {
  if (client?.isOpen) await client.quit().catch(() => {});
  client = null;
  connectPromise = null;
}

module.exports = {
  redisConfigured,
  redisUrl,
  redisGetCacheEntry,
  redisSetCacheEntry,
  redisInvalidatePrefix,
  redisStatus,
  closeRedis,
};
