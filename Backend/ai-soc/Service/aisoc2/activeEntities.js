const os = require("./os");
const { rangeToGte } = require("./modules");

function entityBasename(value) {
  const s = String(value || "").trim();
  if (!s) return "";
  const parts = s.split(/[/\\]/).filter(Boolean);
  return parts.length ? parts[parts.length - 1] : s;
}

/**
 * Entities that produced feature logs in a dashboard range (24h / 7d / 30d).
 * Keeps Top Risky / peer / baseline cards from staying hot when only entity-risk was refreshed.
 * Users need multiple events so a single leftover log doesn't keep them "active".
 */
const ACTIVE_USER_MIN_EVENTS = Math.max(1, Number(process.env.ACTIVE_USER_MIN_EVENTS || 5));

async function loadActiveEntitySets(rangeOrGte = "24h") {
  const gte =
    String(rangeOrGte || "").startsWith("now-") || String(rangeOrGte || "").includes("T")
      ? rangeOrGte
      : rangeToGte(rangeOrGte || "24h");
  const empty = { users: new Set(), hosts: new Set(), ips: new Set(), processes: new Set(), gte };
  try {
    const resp = await os.search(os.INDICES.features, {
      size: 0,
      timeout: "8s",
      track_total_hits: false,
      query: { bool: { must: [{ range: { "@timestamp": { gte, lte: "now" } } }] } },
      aggs: {
        users: { terms: { field: "user.name", size: 5000, min_doc_count: ACTIVE_USER_MIN_EVENTS } },
        hosts: { terms: { field: "host.name", size: 5000 } },
        host_ips: { terms: { field: "host.ip", size: 5000 } },
        source_ips: { terms: { field: "source.ip", size: 5000 } },
        dest_ips: { terms: { field: "destination.ip", size: 2000 } },
        processes: { terms: { field: "process.name", size: 5000 } },
      },
    });
    const users = new Set(
      (resp.aggregations?.users?.buckets || []).map((b) => String(b.key || "").trim()).filter(Boolean)
    );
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
    return { users, hosts, ips, processes, gte };
  } catch (err) {
    console.warn("activeEntitySets", err.message || err);
    return empty;
  }
}

function hasFeatureActivity(entityValue, entityType, active) {
  const v = String(entityValue || "").trim();
  if (!v || !active) return false;
  const t = String(entityType || "").toLowerCase();
  if (t === "user" || t === "user_domain" || t === "user_department" || t === "user_role") {
    return active.users.has(v);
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
    t === "process_pair" ||
    t === "command" ||
    t === "application" ||
    t === "app" ||
    t === "service"
  ) {
    const base = entityBasename(v);
    return active.processes.has(v) || (base && active.processes.has(base));
  }
  // Domains / URLs / hashes are not tracked in endpoint feature aggs.
  if (t === "domain" || t === "url" || t === "hash" || t === "file_hash" || t.includes("domain")) {
    return true;
  }
  // Unknown types: only keep if the raw value appears as user/host/ip/process.
  return (
    active.users.has(v) ||
    active.hosts.has(v) ||
    active.ips.has(v) ||
    active.processes.has(v) ||
    active.processes.has(entityBasename(v))
  );
}

module.exports = { loadActiveEntitySets, hasFeatureActivity };
