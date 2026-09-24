/** TTL cache + single-flight. L1 memory; optional L2 Redis (REDIS_URL / REDIS_HOST). */
const {
  redisGetCacheEntry,
  redisSetCacheEntry,
  redisInvalidatePrefix,
} = require('./redis');

const store = new Map();
const inflight = new Map();
const gens = new Map();

function cached(key, ttlMs, fn, { staleMs = ttlMs } = {}) {
  const now = Date.now();
  const hit = store.get(key);

  if (hit && hit.exp > now) return Promise.resolve(hit.val);

  if (hit && hit.exp + staleMs > now) {
    if (!inflight.has(key)) refresh(key, ttlMs, fn, staleMs);
    return Promise.resolve(hit.val);
  }

  return loadOrRefresh(key, ttlMs, fn, staleMs, now);
}

async function loadOrRefresh(key, ttlMs, fn, staleMs, now) {
  const redisHit = await redisGetCacheEntry(key);
  if (redisHit && redisHit.val !== undefined) {
    const exp = Number(redisHit.exp) || 0;
    const staleUntil = Number(redisHit.staleUntil) || exp + staleMs;
    store.set(key, { val: redisHit.val, exp });
    if (exp > now) return redisHit.val;
    if (staleUntil > now) {
      if (!inflight.has(key)) refresh(key, ttlMs, fn, staleMs);
      return redisHit.val;
    }
  }

  if (inflight.has(key)) return inflight.get(key);
  return refresh(key, ttlMs, fn, staleMs);
}

function refresh(key, ttlMs, fn, staleMs = ttlMs) {
  const gen = gens.get(key) || 0;
  const p = Promise.resolve()
    .then(fn)
    .then(async (val) => {
      if ((gens.get(key) || 0) !== gen) {
        if (inflight.get(key) === p) inflight.delete(key);
        return val;
      }
      const exp = Date.now() + ttlMs;
      const staleUntil = exp + staleMs;
      store.set(key, { val, exp });
      const redisTtlSec = (staleUntil - Date.now()) / 1000;
      await redisSetCacheEntry(key, { val, exp, staleUntil }, redisTtlSec);
      if (inflight.get(key) === p) inflight.delete(key);
      return val;
    })
    .catch((err) => {
      if (inflight.get(key) === p) inflight.delete(key);
      throw err;
    });
  inflight.set(key, p);
  return p;
}

function invalidate(prefixOrKey) {
  const p = String(prefixOrKey || '');
  for (const k of [...store.keys()]) {
    if (k === p || k.startsWith(p)) {
      store.delete(k);
      gens.set(k, (gens.get(k) || 0) + 1);
    }
  }
  for (const k of [...inflight.keys()]) {
    if (k === p || k.startsWith(p)) {
      gens.set(k, (gens.get(k) || 0) + 1);
      inflight.delete(k);
    }
  }
  if (p && !gens.has(p)) gens.set(p, (gens.get(p) || 0) + 1);
  void redisInvalidatePrefix(p);
}

module.exports = { cached, invalidate };
