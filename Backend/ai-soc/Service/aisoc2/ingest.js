const os = require("./os");
const { parsePagination } = require("../../Utils/pagination");

const LOG_SOURCE = [
  "@timestamp",
  "host.name",
  "host.ip",
  "user.name",
  "source.ip",
  "destination.ip",
  "process.name",
  "process.command_line",
  "event.code",
  "event.description",
  "event.severity",
  "rule.level",
  "agent.name",
];

/** Wazuh rule level (0–15) → analyst-facing bucket. */
function severityBucket(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n)) {
    const s = String(raw || "").toLowerCase();
    if (["critical", "high", "medium", "low", "informational", "info"].includes(s)) return s === "info" ? "informational" : s;
    return "informational";
  }
  if (n >= 10) return "critical";
  if (n >= 7) return "high";
  if (n >= 4) return "medium";
  if (n >= 1) return "low";
  return "informational";
}

function mapLogHit(hit) {
  const s = hit._source || {};
  const rawSev = s.event?.severity ?? s["event.severity"] ?? s.rule?.level ?? s["rule.level"];
  return {
    id: hit._id,
    timestamp: s["@timestamp"] || null,
    host: s.host?.name || s["host.name"] || "",
    hostIp: s.host?.ip || s["host.ip"] || "",
    user: s.user?.name || s["user.name"] || "",
    sourceIp: s.source?.ip || s["source.ip"] || "",
    destIp: s.destination?.ip || s["destination.ip"] || "",
    process: s.process?.name || s["process.name"] || "",
    commandLine: s.process?.command_line || s["process.command_line"] || "",
    eventCode: s.event?.code || s["event.code"] || "",
    description: s.event?.description || s["event.description"] || "",
    agent: s.agent?.name || s["agent.name"] || "",
    severity: severityBucket(rawSev),
    severityLevel: Number.isFinite(Number(rawSev)) ? Number(rawSev) : null,
  };
}

function agoSec(iso) {
  if (!iso) return null;
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms)) return null;
  return Math.max(0, Math.round(ms / 1000));
}

function isHumanUser(name) {
  const n = String(name || "").trim();
  if (!n) return false;
  if (/\$$/.test(n)) return false;
  if (/^(LOCAL SERVICE|NETWORK SERVICE|SYSTEM|ANONYMOUS LOGON|DWM-\d+|UMFD-\d+)$/i.test(n)) return false;
  return true;
}

const EVENT_LABELS = {
  4624: "Successful logon",
  4625: "Failed logon",
  4634: "Logoff",
  4648: "Explicit credential logon",
  4672: "Admin privilege assigned",
  4673: "Sensitive privilege used",
  4688: "New process created",
  4689: "Process terminated",
  4697: "Service installed",
  4720: "Scheduled task created",
  4768: "Group membership change",
  4776: "Credential validation",
  5140: "Network share accessed",
  5156: "Windows Filtering Platform connection",
  16384: "System / service state change",
};

function eventLabel(code) {
  const key = String(code || "").trim();
  return EVENT_LABELS[key] || (key ? `Windows event ${key}` : "Unknown event");
}

function processBasename(path) {
  const p = String(path || "").replace(/\\/g, "/");
  const i = p.lastIndexOf("/");
  return i >= 0 ? p.slice(i + 1) : p || path;
}

function buildHostSummary(data) {
  const total = Number(data.events15m) || 0;
  const users = data.topUsers || [];
  const primary = users[0];
  const primaryPct = primary && total ? Math.round((primary.count / total) * 100) : 0;
  const avgPerMin = total ? Math.round(total / 15) : 0;
  const sev = data.severityCounts || {};
  const highCrit = (sev.critical || 0) + (sev.high || 0);
  const codes = data.topEventCodes || [];
  const procs = data.topProcesses || [];

  const headline = primary
    ? `${primary.name} is the active user on this host`
    : total > 0
      ? "Host is reporting — no interactive user attributed"
      : "No recent activity on this host";

  const lines = [];
  if (total > 0) {
    lines.push(
      `${total.toLocaleString()} security events in the last 15 minutes (~${avgPerMin}/min average). ` +
        `Current rate: ${data.eps1m} event${data.eps1m === 1 ? "" : "s"} in the last 60 seconds.`
    );
  }
  if (data.lastLogAgoSec != null) {
    lines.push(
      data.lastLogAgoSec < 120
        ? `Last log arrived ${data.lastLogAgoSec}s ago — this host is ingesting live.`
        : `Last log was ${data.lastLogAgoSec}s ago — ingestion may be delayed.`
    );
  }
  if (primary) {
    lines.push(`${primary.name} generated ~${primaryPct}% of user-attributed activity in this window.`);
  }
  if (codes.length) {
    const top = codes
      .slice(0, 2)
      .map((c) => `${eventLabel(c.code)} (${c.code})`)
      .join("; ");
    lines.push(`Most common actions: ${top}.`);
  }
  if (procs.length) {
    lines.push(
      `Busiest program: ${processBasename(procs[0].name)} (${procs[0].count} related events).`
    );
  }
  if (highCrit === 0 && total > 0) {
    lines.push("Severity mix is medium/low only — typical desktop or admin noise, not an alert spike.");
  } else if (highCrit > 0) {
    lines.push(`${highCrit} high/critical event(s) in this window — review the red/orange lines in the feed.`);
  }

  let activityLevel = "quiet";
  if (data.eps1m >= 50 || avgPerMin >= 30) activityLevel = "busy";
  else if (data.eps1m >= 5 || avgPerMin >= 10 || total >= 20) activityLevel = "normal";

  return {
    headline,
    lines: lines.slice(0, 5),
    activityLevel,
    primaryUser: primary ? { name: primary.name, count: primary.count, pct: primaryPct } : null,
  };
}

/** Fast ingest heartbeat — active hosts in last 5m, EPS last 60s, last log. */
async function getIngestStatus() {
  const [epsResp, hostsResp, lastResp] = await Promise.all([
    os.count(os.INDICES.features, {
      query: { range: { "@timestamp": { gte: "now-60s", lte: "now" } } },
    }),
    os.search(os.INDICES.features, {
      size: 0,
      query: { range: { "@timestamp": { gte: "now-5m", lte: "now" } } },
      aggs: {
        hosts: {
          terms: { field: "host.name", size: 80, order: { last_seen: "desc" } },
          aggs: {
            last_seen: { max: { field: "@timestamp" } },
            events_1m: {
              filter: { range: { "@timestamp": { gte: "now-60s", lte: "now" } } },
            },
            users: { terms: { field: "user.name", size: 6 } },
          },
        },
      },
    }),
    os.search(os.INDICES.features, {
      size: 1,
      sort: [{ "@timestamp": "desc" }],
      _source: ["@timestamp", "host.name"],
    }),
  ]);

  const lastHit = os.sourceHits(lastResp)[0];
  const lastLogAt = lastHit?.["@timestamp"] || null;
  const hosts = (hostsResp.aggregations?.hosts?.buckets || [])
    .filter((b) => b.key)
    .map((b) => ({
      name: b.key,
      events5m: b.doc_count || 0,
      events1m: b.events_1m?.doc_count || 0,
      lastLogAt: b.last_seen?.value_as_string || b.last_seen?.value || null,
      lastLogAgoSec: agoSec(b.last_seen?.value_as_string || b.last_seen?.value),
      users: (b.users?.buckets || [])
        .filter((u) => isHumanUser(u.key))
        .map((u) => ({ name: u.key, count: u.doc_count || 0 })),
    }));

  return {
    generatedAt: new Date().toISOString(),
    eps: Number(epsResp.count) || 0,
    activeHosts: hosts.length,
    lastLogAt,
    lastLogAgoSec: agoSec(lastLogAt),
    lastLogHost: lastHit?.host?.name || lastHit?.["host.name"] || "",
    ingestLagSec: agoSec(lastLogAt),
    hosts,
  };
}

/** Recent log tail (newest first). */
async function listLogs({ host, since, limit = 80, page = 1 } = {}) {
  const { limit: size, from } = parsePagination({ page, limit });
  const must = [{ range: { "@timestamp": { lte: "now" } } }];
  if (since) must.push({ range: { "@timestamp": { gt: since } } });
  else must.push({ range: { "@timestamp": { gte: "now-15m" } } });
  if (host) must.push({ term: { "host.name": host } });

  const resp = await os.search(os.INDICES.features, {
    size,
    from,
    track_total_hits: true,
    sort: [{ "@timestamp": "desc" }],
    _source: LOG_SOURCE,
    query: { bool: { must } },
  });

  const logs = (resp?.hits?.hits || []).map(mapLogHit);
  return { logs, total: os.hitsTotal(resp) };
}

/** Per-host stats + EPS sparkline for the live viewer sidebar/detail. */
async function getHostIngestDetail(hostname) {
  const name = String(hostname || "").trim();
  if (!name) {
    const err = new Error("hostname required");
    err.statusCode = 400;
    throw err;
  }

  const resp = await os.search(os.INDICES.features, {
    size: 0,
    query: {
      bool: {
        must: [{ term: { "host.name": name } }, { range: { "@timestamp": { gte: "now-15m", lte: "now" } } }],
      },
    },
    aggs: {
      last_log: { max: { field: "@timestamp" } },
      first_log: { min: { field: "@timestamp" } },
      eps_1m: { filter: { range: { "@timestamp": { gte: "now-60s", lte: "now" } } } },
      timeline: {
        date_histogram: {
          field: "@timestamp",
          fixed_interval: "1m",
          min_doc_count: 0,
          extended_bounds: { min: "now-15m", max: "now" },
        },
      },
      users: { terms: { field: "user.name", size: 8 } },
      codes: { terms: { field: "event.code", size: 10 } },
      processes: { terms: { field: "process.name", size: 8 } },
      severity: { terms: { field: "event.severity", size: 15 } },
    },
  });

  const ag = resp.aggregations || {};
  const lastLogAt = ag.last_log?.value_as_string || ag.last_log?.value || null;
  const sevCounts = {};
  for (const b of ag.severity?.buckets || []) {
    const bucket = severityBucket(b.key);
    sevCounts[bucket] = (sevCounts[bucket] || 0) + (b.doc_count || 0);
  }
  const events15m = os.hitsTotal(resp);
  const topUsers = (ag.users?.buckets || [])
    .filter((b) => isHumanUser(b.key))
    .map((b) => ({
      name: b.key,
      count: b.doc_count,
      pct: events15m ? Math.round((b.doc_count / events15m) * 1000) / 10 : 0,
    }));
  const topEventCodes = (ag.codes?.buckets || []).map((b) => ({
    code: String(b.key),
    count: b.doc_count,
    label: eventLabel(b.key),
  }));
  const topProcesses = (ag.processes?.buckets || []).map((b) => ({
    name: String(b.key),
    basename: processBasename(b.key),
    count: b.doc_count,
    pct: events15m ? Math.round((b.doc_count / events15m) * 1000) / 10 : 0,
  }));

  const detail = {
    host: name,
    generatedAt: new Date().toISOString(),
    events15m,
    eps1m: ag.eps_1m?.doc_count || 0,
    avgPerMin: events15m ? Math.round(events15m / 15) : 0,
    lastLogAt,
    lastLogAgoSec: agoSec(lastLogAt),
    timeline: (ag.timeline?.buckets || []).map((b) => ({
      t: b.key_as_string || b.key,
      count: b.doc_count || 0,
    })),
    topUsers,
    topEventCodes,
    topProcesses,
    severityCounts: sevCounts,
  };
  detail.summary = buildHostSummary(detail);
  return detail;
}

module.exports = {
  getIngestStatus,
  listLogs,
  getHostIngestDetail,
  mapLogHit,
  severityBucket,
  eventLabel,
  buildHostSummary,
};
