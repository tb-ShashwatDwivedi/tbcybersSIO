const os = require("./os");
const { rangeToGte, rangeToLte } = require("./modules");

function entityBasename(value) {
  const s = String(value || "").trim();
  if (!s) return "";
  const parts = s.split(/[/\\]/).filter(Boolean);
  return parts.length ? parts[parts.length - 1] : s;
}

/** ponytail: min events gate — upgrade via ACTIVE_USER_MIN_EVENTS env */
const ACTIVE_USER_MIN_EVENTS = Math.max(1, Number(process.env.ACTIVE_USER_MIN_EVENTS || 10));
const PEER_MIN_COMPARE_LOGINS = Math.max(1, Number(process.env.PEER_MIN_COMPARE_LOGINS || 10));
const PEER_MIN_COMPARE_EVENTS = Math.max(
  PEER_MIN_COMPARE_LOGINS,
  Number(process.env.PEER_MIN_COMPARE_EVENTS || ACTIVE_USER_MIN_EVENTS)
);
const TTL_MS = Number(process.env.NG_SIEM_SUMMARY_TTL_MS) || 2000;
const cache = new Map();
const inflight = new Map();

function normalizeUserKey(value) {
  let s = String(value || "").trim().toLowerCase();
  if (!s) return "";
  if (s.includes("\\")) s = s.split("\\").pop();
  if (s.includes("@")) s = s.split("@")[0];
  return s;
}

function userMetricsEligible(metrics) {
  if (!metrics) return false;
  const events = Number(metrics.event_count) || 0;
  const logins = Number(metrics.login_count) || 0;
  return events >= PEER_MIN_COMPARE_EVENTS || logins >= PEER_MIN_COMPARE_LOGINS;
}

async function fetchActiveEntitySets(gte, lte = "now") {
  const empty = {
    users: new Set(),
    userMetrics: new Map(),
    hosts: new Set(),
    ips: new Set(),
    processes: new Set(),
    gte,
  };
  try {
    const resp = await os.search(os.INDICES.features, {
      size: 0,
      timeout: "8s",
      track_total_hits: false,
      query: { bool: { must: [{ range: { "@timestamp": { gte, lte } } }] } },
      aggs: {
        users: {
          terms: { field: "user.name", size: 5000, min_doc_count: ACTIVE_USER_MIN_EVENTS },
          aggs: {
            logins: {
              filter: {
                bool: {
                  should: [
                    { term: { "event.category": "authentication" } },
                    { terms: { "event.code": ["4624", "4625", "4648"] } },
                  ],
                  minimum_should_match: 1,
                },
              },
            },
          },
        },
        hosts: { terms: { field: "host.name", size: 5000 } },
        host_ips: { terms: { field: "host.ip", size: 5000 } },
        source_ips: { terms: { field: "source.ip", size: 5000 } },
        dest_ips: { terms: { field: "destination.ip", size: 2000 } },
        processes: { terms: { field: "process.name", size: 5000 } },
      },
    });
    const users = new Set();
    const userMetrics = new Map();
    for (const b of resp.aggregations?.users?.buckets || []) {
      const key = normalizeUserKey(b.key);
      if (!key) continue;
      const metrics = {
        event_count: Number(b.doc_count) || 0,
        login_count: Number(b.logins?.doc_count) || 0,
      };
      userMetrics.set(key, metrics);
      if (userMetricsEligible(metrics)) users.add(key);
    }
    const hosts = new Set(
      (resp.aggregations?.hosts?.buckets || []).map((b) => String(b.key || "").trim()).filter(Boolean)
    );
    const ips = new Set();
    for (const key of ["host_ips", "source_ips", "dest_ips"]) {
      for (const b of resp.aggregations?.[key]?.buckets || []) {
        const v = String(b.key || "").trim();
        if (v) ips.add(v);
      }
    }
    const processes = new Set(
      (resp.aggregations?.processes?.buckets || []).map((b) => String(b.key || "").trim()).filter(Boolean)
    );
    return { users, userMetrics, hosts, ips, processes, gte };
  } catch (err) {
    console.warn("activeEntitySets", err.message || err);
    return empty;
  }
}

async function loadActiveEntitySets(rangeOrGte = "24h") {
  const gte = rangeToGte(rangeOrGte || "24h");
  const lte = rangeToLte(rangeOrGte || "24h");
  const cacheKey = `${gte}|${lte}`;
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.data;

  if (inflight.has(cacheKey)) return inflight.get(cacheKey);

  const pending = fetchActiveEntitySets(gte, lte)
    .then((data) => {
      cache.set(cacheKey, { at: Date.now(), data });
      inflight.delete(cacheKey);
      return data;
    })
    .catch((err) => {
      inflight.delete(cacheKey);
      throw err;
    });

  inflight.set(cacheKey, pending);
  return pending;
}

function hasFeatureActivity(entityValue, entityType, active) {
  const v = String(entityValue || "").trim();
  if (!v || !active) return false;
  const t = String(entityType || "").toLowerCase();
  if (t === "user" || t === "user_domain" || t === "user_department" || t === "user_role") {
    return hasLoggedInUserActivity(v, active);
  }
  if (t === "host") return active.hosts.has(v) || active.ips.has(v);
  if (t === "process_pair") {
    const parts = String(v)
      .split("|")
      .map((x) => x.trim())
      .filter(Boolean);
    return parts.some((p) => {
      const base = entityBasename(p);
      return active.processes.has(p) || (base && active.processes.has(base));
    });
  }
  if (t.includes("ip") || t === "network_pair") {
    if (t === "network_pair") {
      const parts = v
        .split(/[|>,\s]+/)
        .map((x) => x.trim())
        .filter(Boolean);
      return parts.some((p) => active.ips.has(p));
    }
    return active.ips.has(v);
  }
  if (
    t === "process" ||
    t === "process_path" ||
    t === "process_parent" ||
    t === "command" ||
    t === "application" ||
    t === "app" ||
    t === "service"
  ) {
    const base = entityBasename(v);
    return active.processes.has(v) || (base && active.processes.has(base));
  }
  if (t === "domain" || t === "url" || t === "hash" || t === "file_hash" || t.includes("domain")) {
    return true;
  }
  return (
    hasLoggedInUserActivity(v, active) ||
    active.hosts.has(v) ||
    active.ips.has(v) ||
    active.processes.has(v) ||
    active.processes.has(entityBasename(v))
  );
}

/** Users with enough forwarded feature logs in the dashboard window (not AD-only ghosts). */
function hasLoggedInUserActivity(entityValue, active) {
  const key = normalizeUserKey(entityValue);
  if (!key || !active?.users) return false;
  return active.users.has(key);
}

module.exports = {
  loadActiveEntitySets,
  hasFeatureActivity,
  hasLoggedInUserActivity,
  normalizeUserKey,
  userMetricsEligible,
};
