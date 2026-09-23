/** Tiny TTL cache + single-flight coalesce. Optional stale-while-revalidate. */
const store = new Map();
const inflight = new Map();
/** Bumped on invalidate so late in-flight writes cannot re-poison the cache. */
const gens = new Map();

function cached(key, ttlMs, fn, { staleMs = ttlMs } = {}) {
  const now = Date.now();
  const hit = store.get(key);

  if (hit && hit.exp > now) return Promise.resolve(hit.val);

  if (hit && hit.exp + staleMs > now) {
    if (!inflight.has(key)) refresh(key, ttlMs, fn);
    return Promise.resolve(hit.val);
  }

  if (inflight.has(key)) return inflight.get(key);
  return refresh(key, ttlMs, fn);
}

function refresh(key, ttlMs, fn) {
  const gen = gens.get(key) || 0;
  const p = Promise.resolve()
    .then(fn)
    .then((val) => {
      if ((gens.get(key) || 0) !== gen) {
        if (inflight.get(key) === p) inflight.delete(key);
        return val;
      }
      store.set(key, { val, exp: Date.now() + ttlMs });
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
  const p = String(prefixOrKey || "");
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
  // Ensure next miss for this exact key also bumps if only prefix matched store earlier
  if (p && !gens.has(p)) gens.set(p, (gens.get(p) || 0) + 1);
}

module.exports = { cached, invalidate };
