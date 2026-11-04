const os = require("./os");
const { isFixtureEntity } = require("./dashboard");
const { loadActiveEntitySets, hasFeatureActivity } = require("./activeEntities");

const FIELD_LABELS = {
  event_count: "Events in training window",
  login_count: "Logins",
  login_success_count: "Successful logins",
  login_failure_count: "Failed logins",
  login_after_hours_count: "Logins outside office hours",
  after_hours_count: "Events outside office hours",
  privilege_events: "Privilege events",
  unique_hosts: "Distinct hosts",
  unique_ips: "Distinct IPs",
  unique_countries: "Distinct countries",
  unique_processes: "Distinct processes",
  unique_apps: "Distinct apps",
  unique_devices: "Distinct devices",
  unique_sessions: "Distinct sessions",
  unique_user_agents: "Distinct user-agents",
  unique_source_types: "Distinct source types",
  login_unique_ips: "Login IPs",
  login_unique_countries: "Login countries",
  bytes_total: "Bytes total",
  avg_session_duration: "Avg session duration (sec)",
  avg_hour: "Typical activity time (IST)",
  first_seen: "First seen",
  last_seen: "Last seen",
  train_range_label: "Data window",
  last_trained_at: "Last trained",
  next_retrain_at: "Next training",
  model_name: "Model",
  baseline_version: "Baseline version",
  dimension: "Profile dimension",
  entity_class: "Entity class",
  top_hosts: "Top hosts",
  top_countries: "Top countries",
  top_source_types: "Top source types",
};

/** Identity / place entities — login + office-hours narrative is meaningful. */
const IDENTITY_TYPES = new Set([
  "user",
  "host",
  "source_ip",
  "destination_ip",
  "host_ip",
  "geo_country",
  "geo_city",
  "user_role",
  "user_domain",
  "user_department",
  "device",
  "device_id",
]);

/** Execution entities — volume / hosts / parents, not login story. */
const EXECUTION_TYPES = new Set([
  "process",
  "process_path",
  "process_parent",
  "command",
  "application",
  "service",
  "url",
  "domain",
]);

function entityFamily(entityType) {
  const t = String(entityType || "").toLowerCase();
  if (IDENTITY_TYPES.has(t)) return "identity";
  if (EXECUTION_TYPES.has(t)) return "execution";
  if (t === "session") return "session";
  if (t === "file" || t === "file_hash") return "file";
  return "other";
}

const HOUR_LABELS = Array.from({ length: 24 }, (_, h) => {
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return `${h12}${ampm}`;
});

function fixtureMustNot() {
  return [
    { prefix: { entity_value: "smoke." } },
    { prefix: { entity_value: "dummy." } },
    { prefix: { entity_value: "DUMMY-" } },
    { prefix: { entity_value: "dummy-" } },
    { prefix: { entity_value: "raritytest_" } },
    { wildcard: { entity_value: "*.corp.local" } },
  ];
}

function fmtNum(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return null;
  if (Math.abs(v) >= 1000) return Math.round(v).toLocaleString();
  if (Number.isInteger(v)) return String(v);
  return String(Math.round(v * 10) / 10);
}

function hourLabel(h) {
  const n = Number(h);
  if (!Number.isFinite(n)) return null;
  const hr = Math.max(0, Math.min(23, Math.round(n)));
  return HOUR_LABELS[hr];
}

function entityBasename(value) {
  return String(value || "")
    .split("|")
    .pop()
    .split(/[/\\]/)
    .pop() || String(value || "");
}

function hourHistogram24(hist) {
  const out = Array(24).fill(0);
  if (!hist || typeof hist !== "object") return out;
  for (const [k, v] of Object.entries(hist)) {
    const h = Number(k);
    if (h >= 0 && h < 24) out[h] = Number(v) || 0;
  }
  return out;
}

function normalizeBars(values) {
  const max = Math.max(...values, 1);
  return values.map((v) => Math.round((v / max) * 100));
}

function pct(n, total) {
  const t = Number(total);
  const v = Number(n);
  if (!Number.isFinite(t) || t <= 0 || !Number.isFinite(v)) return null;
  return Math.round((v / t) * 1000) / 10;
}

function compareStatus(current, baseline, peerP95) {
  const c = Number(current);
  const b = Number(baseline);
  if (c === 0 && b > 0) return "inactive";
  if (!Number.isFinite(c) || !Number.isFinite(b) || b <= 0) return "unknown";
  const ratio = c / b;
  const p95 = Number(peerP95);
  if (Number.isFinite(p95) && p95 > 0 && c > p95 * 1.1) return "high";
  if (ratio >= 1.35) return "high";
  if (ratio <= 0.65) return "low";
  return "normal";
}

function formatWhen(iso) {
  if (!iso) return null;
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    const parts = d.toLocaleString("en-US", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    });
    return `${parts} IST`;
  } catch {
    return String(iso);
  }
}

function daysAgo(iso) {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  return Math.max(0, Math.round((Date.now() - t) / 86400000));
}

const BASELINE_MODEL_NAME = "behavior_baseline_v1";
const DEFAULT_RETRAIN_EVERY_DAYS = 15;

function addDaysIso(iso, days) {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  return new Date(t + days * 86400000).toISOString();
}

function daysUntil(iso) {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  return Math.round((t - Date.now()) / 86400000);
}

async function lookupBaselineTrainSchedule(src = {}) {
  let last = null;
  let next = null;
  let every = DEFAULT_RETRAIN_EVERY_DAYS;
  let due = false;
  try {
    const resp = await os.search(os.INDICES.modelState, {
      size: 1,
      query: { term: { model_name: BASELINE_MODEL_NAME } },
      sort: [{ "@timestamp": "desc" }],
      _source: [
        "last_trained_at",
        "next_retrain_at",
        "retrain_every_days",
        "retrain_due",
        "train_window_days",
        "rolling_window",
        "@timestamp",
      ],
    });
    const state = os.sourceHits(resp)[0] || {};
    last = state.last_trained_at || null;
    next = state.next_retrain_at || null;
    every = Number(state.retrain_every_days) || DEFAULT_RETRAIN_EVERY_DAYS;
    due = Boolean(state.retrain_due);
  } catch {
    /* fall through to baseline doc timestamps */
  }
  if (!last) last = src["@timestamp"] || src.window_end || null;
  if (!next && last) next = addDaysIso(last, every);
  return {
    last_trained_at: last,
    next_retrain_at: next,
    retrain_every_days: every,
    retrain_due: due || (next ? Date.parse(next) <= Date.now() : false),
    data_window_label: src.train_range_label || "",
  };
}

function parseNetworkPair(value) {
  const raw = String(value || "").trim();
  const arrow = raw.match(/^(.+?)\s*(?:->|→)\s*(.+)$/);
  if (arrow) return { src: arrow[1].trim(), dst: arrow[2].trim() };
  const pipe = raw.split("|").map((s) => s.trim()).filter(Boolean);
  if (pipe.length === 2) return { src: pipe[0], dst: pipe[1] };
  const parts = raw.split(/[|>,\s]+/).map((s) => s.trim()).filter(Boolean);
  if (parts.length >= 2) return { src: parts[0], dst: parts[1] };
  return null;
}

function parseProcessPair(value) {
  const parts = String(value || "").split("|").map((s) => s.trim()).filter(Boolean);
  if (parts.length < 2) return null;
  return { parent: parts[0], child: parts.slice(1).join("|") };
}

/** Build OpenSearch clauses for matching baseline entity → feature docs. */
function entityFeatureQuery(entityType, entityValue) {
  const ev = String(entityValue || "").trim();
  const et = String(entityType || "").toLowerCase();
  if (!ev) return null;

  const procClauses = (path) => {
    const p = String(path || "").trim();
    if (!p) return [];
    const base = entityBasename(p);
    const clauses = [{ term: { "process.name": p } }, { term: { "process.path": p } }];
    if (base.length >= 4) {
      const escaped = base.replace(/[?*\\]/g, "\\$&");
      clauses.push({ wildcard: { "process.name": `*${escaped}` } });
      clauses.push({ wildcard: { "process.path": `*${escaped}` } });
    }
    return clauses;
  };

  if (et === "network_pair") {
    const pair = parseNetworkPair(ev);
    if (!pair) return null;
    return {
      mode: "must",
      clauses: [{ term: { "source.ip": pair.src } }, { term: { "destination.ip": pair.dst } }],
    };
  }
  if (et === "process_pair") {
    const pair = parseProcessPair(ev);
    if (!pair) return null;
    const childShould = procClauses(pair.child);
    return {
      mode: "must",
      clauses: [
        { term: { "process.parent_name": pair.parent } },
        { bool: { should: childShould.length ? childShould : [{ term: { "process.name": pair.child } }], minimum_should_match: 1 } },
      ],
    };
  }
  if (et === "process_parent") {
    return { mode: "should", clauses: [{ term: { "process.parent_name": ev } }] };
  }
  if (et === "process_path") {
    return { mode: "should", clauses: procClauses(ev) };
  }
  if (et === "file") {
    const clauses = [{ term: { "file.path": ev } }];
    for (const seg of ev.split(/[/\\]/).filter(Boolean)) {
      if (seg.length >= 8 && !/^S-1-5-/i.test(seg) && !/^HKEY_/i.test(seg) && !/^System$/i.test(seg)) {
        clauses.push({ wildcard: { "file.path": `*${seg.replace(/[?*\\]/g, "\\$&")}*` } });
      }
    }
    return { mode: "should", clauses };
  }
  if (et === "file_hash") return { mode: "should", clauses: [{ term: { "file.hash": ev } }] };
  if (et === "process" || /\.(exe|dll|bin|scr)$/i.test(entityBasename(ev))) {
    return { mode: "should", clauses: procClauses(ev) };
  }
  if (et === "user" || et === "user_domain") {
    const field = et === "user_domain" ? "user.domain" : "user.name";
    return { mode: "should", clauses: [{ term: { [field]: ev } }] };
  }
  if (et === "host") return { mode: "should", clauses: [{ term: { "host.name": ev } }] };
  if (et === "host_ip") return { mode: "should", clauses: [{ term: { "host.ip": ev } }] };
  if (et === "destination_ip") return { mode: "should", clauses: [{ term: { "destination.ip": ev } }] };
  if (et === "source_ip") return { mode: "should", clauses: [{ term: { "source.ip": ev } }] };
  if (et === "application" || et === "app") return { mode: "should", clauses: [{ term: { "application.name": ev } }] };
  if (et === "service") return { mode: "should", clauses: [{ term: { "service.name": ev } }] };
  if (et === "session") {
    const clauses = [{ term: { "session.id": ev } }];
    if (/^0x[0-9a-f]+$/i.test(ev)) {
      clauses.push({ term: { "session.id": String(parseInt(ev.slice(2), 16)) } });
    }
    return { mode: "should", clauses };
  }
  if (et === "command") {
    return { mode: "should", clauses: [{ match_phrase: { "process.command_line": ev } }] };
  }
  if (et === "domain") return { mode: "should", clauses: [{ term: { "dns.domain": ev } }] };
  if (et === "geo_country") return { mode: "should", clauses: [{ term: { "geo.country": ev } }] };
  if (et === "url") {
    const tail = ev.length > 48 ? ev.slice(-48) : ev;
    return { mode: "should", clauses: [{ term: { "http.url": ev } }, { wildcard: { "http.url": `*${tail.replace(/[?*\\]/g, "\\$&")}` } }] };
  }
  if (et === "user_role") {
    const snippet = ev.length > 40 ? ev.slice(0, 40) : ev;
    return {
      mode: "should",
      clauses: [
        { term: { "user.role": ev } },
        { wildcard: { "user.role": `*${snippet.replace(/[?*\\'"]/g, "").slice(0, 24)}*` } },
      ],
    };
  }
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ev)) {
    return {
      mode: "should",
      clauses: [{ term: { "source.ip": ev } }, { term: { "destination.ip": ev } }, { term: { "host.ip": ev } }],
    };
  }
  return {
    mode: "should",
    clauses: [
      { term: { "user.name": ev } },
      { term: { "host.name": ev } },
      ...procClauses(ev),
    ],
  };
}

function featureBoolQuery(entityType, entityValue, timeRange) {
  const spec = entityFeatureQuery(entityType, entityValue);
  if (!spec?.clauses?.length) return null;
  if (spec.mode === "must") {
    return { bool: { must: [timeRange, ...spec.clauses] } };
  }
  return { bool: { must: [timeRange], should: spec.clauses, minimum_should_match: 1 } };
}

function rollupFeatureHours(buckets) {
  const hourly = Array(24).fill(0);
  for (const b of buckets || []) {
    const h = Number(b.key);
    if (h >= 0 && h < 24) hourly[h] = b.doc_count;
  }
  return hourly;
}

function loginFailureFilter() {
  return {
    bool: {
      should: [
        { terms: { "event.code": ["4625"] } },
        { term: { "authentication.status": "failed" } },
        { wildcard: { "authentication.status": "*fail*" } },
      ],
      minimum_should_match: 1,
    },
  };
}

async function searchCurrentFeatures(entityType, entityValue, { withHourly = true } = {}) {
  const timeRange = { range: { "@timestamp": { gte: "now-7d", lte: "now" } } };
  const query = featureBoolQuery(entityType, entityValue, timeRange);
  if (!query) return null;

  const aggs = {
    today: {
      filter: { range: { "@timestamp": { gte: "now-24h", lte: "now" } } },
    },
    after_hours: { filter: { term: { "feature.after_hours": true } } },
    login_failures: { filter: loginFailureFilter() },
    hosts: { terms: { field: "host.name", size: 8 } },
    users: { terms: { field: "user.name", size: 8 } },
    host_count: { cardinality: { field: "host.name", precision_threshold: 100 } },
    last_event: { max: { field: "@timestamp" } },
  };
  if (withHourly) {
    aggs.by_hour = { terms: { field: "feature.hour", size: 24, order: { _key: "asc" } } };
  }
  return os.search(os.INDICES.features, {
    size: 0,
    track_total_hits: true,
    timeout: "3s",
    query,
    aggs,
  });
}

async function lookupCurrentPerformance(entityType, entityValue) {
  const empty = {
    windowDays: 7,
    events: 0,
    todayEvents: 0,
    afterHours: 0,
    hosts: [],
    users: [],
    hostCount: 0,
    loginFailures: 0,
    hourly: Array(24).fill(0),
    dailyAvg: 0,
    afterHoursPct: null,
    lastEventAt: null,
    mapped: Boolean(entityFeatureQuery(entityType, entityValue)),
  };
  if (!empty.mapped) return empty;

  let resp;
  try {
    resp = await searchCurrentFeatures(entityType, entityValue, { withHourly: true });
  } catch {
    try {
      resp = await searchCurrentFeatures(entityType, entityValue, { withHourly: false });
    } catch {
      return empty;
    }
  }
  if (!resp) return empty;

  const hourly = rollupFeatureHours(resp.aggregations?.by_hour?.buckets);
  const events = os.hitsTotal(resp);
  const todayEvents = Number(resp.aggregations?.today?.doc_count) || 0;
  const afterHours = Number(resp.aggregations?.after_hours?.doc_count) || 0;
  const loginFailures = Number(resp.aggregations?.login_failures?.doc_count) || 0;
  const lastEventAt = resp.aggregations?.last_event?.value_as_string || null;
  const hostBuckets = resp.aggregations?.hosts?.buckets || [];
  const hostCard =
    resp.aggregations?.host_count?.value != null
      ? Number(resp.aggregations.host_count.value)
      : hostBuckets.length;
  return {
    windowDays: 7,
    events,
    todayEvents,
    afterHours,
    hosts: hostBuckets.map((b) => ({ name: b.key, count: b.doc_count })),
    users: (resp.aggregations?.users?.buckets || []).map((b) => ({ name: b.key, count: b.doc_count })),
    hostCount: events > 0 ? hostCard : 0,
    loginFailures,
    hourly,
    dailyAvg: Math.round(events / 7),
    afterHoursPct: pct(afterHours, events),
    lastEventAt,
    mapped: true,
  };
}

function buildInsights(src, current, peer) {
  const lines = [];
  const family = entityFamily(src.entity_type);
  const type = String(src.entity_type || "entity").replace(/_/g, " ");
  const name = src.entity_value || "this entity";
  const windowDays = Number(src.window_days) || 30;
  const events = Number(src.event_count) || 0;
  const daily = events > 0 ? Math.round(events / windowDays) : 0;

  if (family === "execution") {
    lines.push(
      `The model learned how often ${type} “${entityBasename(name)}” normally appears` +
        (src.train_range_label ? ` using data from ${src.train_range_label}` : " from the training window") +
        "."
    );
  } else if (family === "session") {
    lines.push(
      `The model learned the normal shape of session “${entityBasename(name)}”` +
        (src.train_range_label ? ` from ${src.train_range_label}` : " from the training window") +
        "."
    );
  } else if (family === "file") {
    lines.push(
      `The model learned how file “${entityBasename(name)}” normally shows up in telemetry` +
        (src.train_range_label ? ` (${src.train_range_label})` : "") +
        "."
    );
  } else {
    lines.push(
      `The model learned what normal looks like for ${type} ${name}` +
        (src.train_range_label ? ` using data from ${src.train_range_label}` : " from the training window") +
        "."
    );
  }

  if (daily > 0) {
    lines.push(
      `During training, about ${daily.toLocaleString()} events per day was typical (${events.toLocaleString()} over ${windowDays} days).`
    );
  }

  if (family === "identity") {
    const hour = hourLabel(src.avg_hour);
    if (hour) lines.push(`Most activity clustered around ${hour} IST.`);
    const hosts = Array.isArray(src.top_hosts) ? src.top_hosts.filter(Boolean).slice(0, 3) : [];
    if (hosts.length) lines.push(`Usually seen on ${hosts.join(", ")}.`);
    const ahPct = pct(src.after_hours_count, events);
    if (ahPct != null && ahPct > 0) {
      lines.push(
        `${ahPct}% of training activity was outside office hours (before 9:00 AM or from 6:00 PM IST).`
      );
    }
    if (Number(src.login_failure_count) > 0 && Number(src.login_count) > 0) {
      const failPct = pct(src.login_failure_count, src.login_count);
      lines.push(`${fmtNum(src.login_failure_count)} failed logins (${failPct}% of logins in training).`);
    }
    if (Number(current.loginFailures) > 0) {
      lines.push(`${current.loginFailures.toLocaleString()} failed logins in the last 7 days.`);
    } else if (Number(src.login_count) > 0 && current.mapped) {
      lines.push("No failed logins in the last 7 days.");
    }
  } else if (family === "execution") {
    const hosts = Array.isArray(src.top_hosts) ? src.top_hosts.filter(Boolean).slice(0, 3) : [];
    if (hosts.length) lines.push(`Most often observed on ${hosts.join(", ")}.`);
    else if (src.unique_hosts != null) lines.push(`Seen across ${fmtNum(src.unique_hosts)} distinct host(s) in training.`);
    if (src.unique_users != null && Number(src.unique_users) > 0) {
      lines.push(`Associated with ${fmtNum(src.unique_users)} distinct user(s).`);
    }
    if (Number(src.unique_processes) > 1) {
      lines.push(`${fmtNum(src.unique_processes)} related process name(s) in the training profile.`);
    }
    if (Number(src.privilege_events) > 0) {
      lines.push(`${fmtNum(src.privilege_events)} privilege-related events in training.`);
    }
  } else if (family === "session") {
    if (src.avg_session_duration != null && Number(src.avg_session_duration) > 0) {
      lines.push(`Average session duration in training: ~${fmtNum(src.avg_session_duration)} seconds.`);
    }
    const hosts = Array.isArray(src.top_hosts) ? src.top_hosts.filter(Boolean).slice(0, 3) : [];
    if (hosts.length) lines.push(`Tied to host(s): ${hosts.join(", ")}.`);
    if (src.bytes_total != null && Number(src.bytes_total) > 0) {
      lines.push(`About ${fmtNum(src.bytes_total)} bytes transferred in the training window.`);
    }
  } else if (family === "file") {
    const hosts = Array.isArray(src.top_hosts) ? src.top_hosts.filter(Boolean).slice(0, 3) : [];
    if (hosts.length) lines.push(`Seen on ${hosts.join(", ")}.`);
    if (src.unique_processes != null) lines.push(`Touched by ${fmtNum(src.unique_processes)} process name(s).`);
  } else {
    const hour = hourLabel(src.avg_hour);
    if (hour) lines.push(`Activity often clustered around ${hour} IST.`);
    if (src.unique_hosts != null) lines.push(`${fmtNum(src.unique_hosts)} distinct host(s) in training.`);
  }

  if (current.events > 0) {
    const nowDaily = current.dailyAvg;
    const ratio = daily > 0 ? nowDaily / daily : null;
    if (current.todayEvents > 0) {
      lines.push(`Last 24 hours: ${current.todayEvents.toLocaleString()} feature events.`);
    }
    if (ratio != null && ratio >= 1.5) {
      lines.push(
        `Recently much busier: ~${nowDaily.toLocaleString()} events/day in the last 7 days (${Math.round(ratio)}× training pace).`
      );
    } else if (ratio != null && ratio <= 0.6) {
      lines.push(`Recently quieter: ~${nowDaily.toLocaleString()} events/day in the last 7 days.`);
    } else if (nowDaily > 0) {
      lines.push(`Recently ~${nowDaily.toLocaleString()} events/day in the last 7 days — close to training pace.`);
    }
  } else if (current.todayEvents === 0 && current.events === 0) {
    const lastTrain = formatWhen(src.last_seen);
    const ago = daysAgo(src.last_seen);
    if (lastTrain) {
      lines.push(
        `No feature events in the last 7 days. Last seen in training data: ${lastTrain}${ago != null ? ` (${ago} days ago)` : ""}.`
      );
    } else {
      lines.push(
        current.mapped
          ? "No matching feature events in the last 7 days — this entity appears inactive right now."
          : "Could not map this baseline entity type to live feature fields."
      );
    }
  }
  if (peer?.group_label) {
    lines.push(
      `Compared with peer cluster “${peer.group_label}” (${peer.member_count} members)${peer.is_outlier ? " — flagged as an outlier in this group" : ""}.`
    );
  }
  return lines;
}

function buildComparisons(src, current, peer) {
  const windowDays = Number(src.window_days) || 30;
  const bench = peer?.benchmarks || {};
  const eventBench = bench.event_count || bench.login_count || {};
  const ahBench = bench.after_hours_count || {};
  const baselineDaily = Math.round((Number(src.event_count) || 0) / windowDays);
  const baselineAhDaily = Math.round((Number(src.after_hours_count) || 0) / windowDays);
  const currentAhDaily = Math.round((current.afterHours || 0) / 7);
  const baselineWeekly = baselineDaily * 7;
  const peerWeeklyMedian = eventBench.median != null ? Math.round((Number(eventBench.median) / windowDays) * 7) : null;
  const peerWeeklyP95 = eventBench.p95 != null ? Math.round((Number(eventBench.p95) / windowDays) * 7) : null;
  const rows = [
    {
      key: "today_events",
      label: "Last 24 hours",
      baseline: baselineDaily > 0 ? baselineDaily : null,
      current: current.todayEvents,
      unit: "events",
      peerMedian: eventBench.median != null ? Math.round(Number(eventBench.median) / windowDays) : null,
      peerP95: eventBench.p95 != null ? Math.round(Number(eventBench.p95) / windowDays) : null,
      status: compareStatus(current.todayEvents, baselineDaily, eventBench.p95 ? Number(eventBench.p95) / windowDays : null),
      hint: "Feature events today vs typical daily volume from training",
    },
    {
      key: "week_events",
      label: "Last 7 days",
      baseline: baselineWeekly > 0 ? baselineWeekly : null,
      current: current.events,
      unit: "events total",
      peerMedian: peerWeeklyMedian,
      peerP95: peerWeeklyP95,
      status: compareStatus(current.events, baselineWeekly, peerWeeklyP95),
      hint: "Total feature events in 7d vs expected week at training pace",
    },
    {
      key: "daily_events",
      label: "Daily activity",
      baseline: baselineDaily,
      current: current.dailyAvg,
      unit: "events/day",
      peerMedian: eventBench.median != null ? Math.round(Number(eventBench.median) / windowDays) : null,
      peerP95: eventBench.p95 != null ? Math.round(Number(eventBench.p95) / windowDays) : null,
      status: compareStatus(current.dailyAvg, baselineDaily, eventBench.p95 ? Number(eventBench.p95) / windowDays : null),
      hint: "How many feature events per day — baseline vs last 7 days",
    },
  ];
  const family = entityFamily(src.entity_type);
  if (family === "identity") {
    rows.push({
      key: "after_hours",
      label: "Outside office hours",
      baseline: baselineAhDaily,
      current: currentAhDaily,
      unit: "events/day",
      peerMedian: ahBench.median != null ? Math.round(Number(ahBench.median) / windowDays) : null,
      peerP95: ahBench.p95 != null ? Math.round(Number(ahBench.p95) / windowDays) : null,
      status: compareStatus(currentAhDaily, baselineAhDaily, ahBench.p95 ? Number(ahBench.p95) / windowDays : null),
      hint: "Events before 9:00 AM or from 6:00 PM IST",
    });
  }
  if (family === "identity" && Number(src.login_count) > 0) {
    const failures = Number(src.login_failure_count) || 0;
    const failBench = bench.login_failure_count || {};
    const baseline7d = failures > 0 ? Math.max(1, Math.round((failures / windowDays) * 7)) : 0;
    const liveFailures = Number(current.loginFailures) || 0;
    const peerFail7d =
      failBench.median != null ? Math.max(0, Math.round((Number(failBench.median) / windowDays) * 7)) : null;
    const peerFailP95 =
      failBench.p95 != null ? Math.max(0, Math.round((Number(failBench.p95) / windowDays) * 7)) : null;
    rows.push({
      key: "failed_logins",
      label: "Failed logins",
      baseline: failures,
      current: liveFailures,
      unit: "failures",
      peerMedian: peerFail7d,
      peerP95: peerFailP95,
      status: compareStatus(liveFailures, baseline7d, peerFailP95),
      hint: "Training total vs failed authentication events in the last 7 days",
    });
  }
  if (src.unique_hosts != null) {
    rows.push({
      key: "hosts",
      label: "Distinct hosts",
      baseline: Number(src.unique_hosts) || 0,
      current: current.hostCount || 0,
      unit: "hosts",
      peerMedian: bench.unique_hosts?.median != null ? Number(bench.unique_hosts.median) : null,
      peerP95: bench.unique_hosts?.p95 != null ? Number(bench.unique_hosts.p95) : null,
      status: compareStatus(current.hostCount || 0, Number(src.unique_hosts) || 0, bench.unique_hosts?.p95),
      hint: "Distinct machines seen in last 7 days vs training",
    });
  }
  return rows;
}

function buildHighlights(src, current, schedule = null) {
  const windowDays = Number(src.window_days) || 30;
  const events = Number(src.event_count) || 0;
  const last = schedule?.last_trained_at || src["@timestamp"] || src.window_end || null;
  const next = schedule?.next_retrain_at || null;
  const every = schedule?.retrain_every_days || DEFAULT_RETRAIN_EVERY_DAYS;
  const until = daysUntil(next);
  const ago = daysAgo(last);
  return [
    {
      label: "Last trained",
      value: formatWhen(last) || "—",
      detail:
        [
          ago != null ? `${ago}d ago` : null,
          src.train_range_label ? `data ${src.train_range_label}` : null,
        ]
          .filter(Boolean)
          .join(" · ") || "",
    },
    {
      label: "Next training",
      value: formatWhen(next) || "—",
      detail:
        [
          schedule?.retrain_due
            ? "retrain due now"
            : until != null
              ? until >= 0
                ? `in ${until}d`
                : `${Math.abs(until)}d overdue`
              : null,
          `every ${every}d`,
        ]
          .filter(Boolean)
          .join(" · ") || "",
    },
    {
      label: "Typical daily volume",
      value: events > 0 ? `~${Math.round(events / windowDays).toLocaleString()} events/day` : "—",
      detail: `${events.toLocaleString()} total in training`,
    },
    {
      label: "Peak hour",
      value: hourLabel(src.avg_hour) || "—",
      detail: src.avg_hour != null ? `hour ${fmtNum(src.avg_hour)}` : "",
    },
    {
      label: "Last seen in logs",
      value: src.last_seen ? formatWhen(src.last_seen) || "—" : "—",
      detail:
        current.events === 0
          ? `No live events in last 7d${daysAgo(src.last_seen) != null ? ` · ${daysAgo(src.last_seen)}d ago` : ""}`
          : current.lastEventAt
            ? `Latest live event ${formatWhen(current.lastEventAt)}`
            : "Active in last 7 days",
    },
    {
      label: "After hours (training)",
      value: pct(src.after_hours_count, events) != null ? `${pct(src.after_hours_count, events)}%` : "—",
      detail: `${fmtNum(src.after_hours_count) || 0} events in training`,
    },
  ];
}

function readableSummary(src) {
  const family = entityFamily(src.entity_type);
  const type = String(src.entity_type || "entity").replace(/_/g, " ");
  const name = src.entity_value || "unknown";
  const bits = [`${type} ${entityBasename(name)}`];
  const events = fmtNum(src.event_count);
  if (events) bits.push(`about ${events} events in the training window`);
  if (family === "identity") {
    const hour = hourLabel(src.avg_hour);
    if (hour) bits.push(`most active around ${hour} IST`);
    const hosts = Array.isArray(src.top_hosts) ? src.top_hosts.filter(Boolean).slice(0, 3) : [];
    if (hosts.length) bits.push(`often seen on ${hosts.join(", ")}`);
    else if (src.unique_hosts != null) bits.push(`${fmtNum(src.unique_hosts)} distinct host(s)`);
    if (src.after_hours_count != null && Number(src.after_hours_count) > 0) {
      bits.push(`${fmtNum(src.after_hours_count)} events outside office hours`);
    }
  } else if (family === "execution") {
    if (src.unique_hosts != null) bits.push(`${fmtNum(src.unique_hosts)} host(s)`);
    if (Number(src.privilege_events) > 0) bits.push(`${fmtNum(src.privilege_events)} privilege events`);
  } else if (family === "session") {
    if (src.avg_session_duration != null && Number(src.avg_session_duration) > 0) {
      bits.push(`avg duration ${fmtNum(src.avg_session_duration)}s`);
    }
    if (src.unique_hosts != null) bits.push(`${fmtNum(src.unique_hosts)} host(s)`);
  } else if (family === "file") {
    if (src.unique_hosts != null) bits.push(`${fmtNum(src.unique_hosts)} host(s)`);
    if (src.unique_processes != null) bits.push(`${fmtNum(src.unique_processes)} process(es)`);
  } else if (src.unique_hosts != null) {
    bits.push(`${fmtNum(src.unique_hosts)} host(s)`);
  }
  if (src.train_range_label) bits.push(`trained on ${src.train_range_label}`);
  else if (src.model_name) bits.push(`model ${src.model_name}`);
  return bits.join(" — ") + ".";
}

function baselineListSummary(src) {
  const family = entityFamily(src.entity_type);
  const windowDays = Number(src.window_days) || 30;
  const events = Number(src.event_count) || 0;
  const daily = events > 0 ? Math.round(events / windowDays) : 0;
  const parts = [];
  if (daily > 0) parts.push(`~${daily.toLocaleString()}/day`);
  if (src.unique_hosts != null) parts.push(`${fmtNum(src.unique_hosts)} host(s)`);
  if (family === "identity" && Number(src.login_failure_count) > 0) {
    parts.push(`${fmtNum(src.login_failure_count)} failed logins`);
  }
  if (family === "execution" && Number(src.privilege_events) > 0) {
    parts.push(`${fmtNum(src.privilege_events)} privilege`);
  }
  if (family === "session" && src.avg_session_duration != null && Number(src.avg_session_duration) > 0) {
    parts.push(`avg ${fmtNum(src.avg_session_duration)}s`);
  }
  const ago = daysAgo(src.last_seen);
  if (ago != null) parts.push(`last seen ${ago}d ago`);
  return parts.join(" · ");
}

function profileFields(src) {
  const family = entityFamily(src.entity_type);
  const skipKeys = new Set();
  if (Number(src.login_count) === Number(src.event_count)) {
    skipKeys.add("login_count");
    skipKeys.add("login_success_count");
    skipKeys.add("login_after_hours_count");
  }
  if (family !== "identity") {
    skipKeys.add("login_count");
    skipKeys.add("login_success_count");
    skipKeys.add("login_failure_count");
    skipKeys.add("login_after_hours_count");
    skipKeys.add("login_unique_ips");
    skipKeys.add("login_unique_countries");
    skipKeys.add("after_hours_count");
    skipKeys.add("avg_hour");
  }
  const out = [];
  for (const [key, label] of Object.entries(FIELD_LABELS)) {
    if (skipKeys.has(key)) continue;
    if (src[key] == null || src[key] === "") continue;
    if (typeof src[key] === "number" && src[key] === 0 && !["login_failure_count", "privilege_events"].includes(key)) {
      continue;
    }
    let value = src[key];
    if (Array.isArray(value)) value = value.filter(Boolean).slice(0, 12).join(", ");
    else if (key === "avg_hour") value = hourLabel(value) ? `${hourLabel(value)} IST` : fmtNum(value);
    else if (typeof value === "number") value = fmtNum(value);
    else value = String(value);
    out.push({ key, label, value });
  }
  // leftover numeric/keyword fields not in labels
  for (const [key, value] of Object.entries(src)) {
    if (FIELD_LABELS[key] || ["entity_type", "entity_value", "profile", "adaptive_profile", "hour_histogram", "@timestamp", "run_id", "module", "test_tag"].includes(key)) {
      continue;
    }
    if (value == null || value === "" || typeof value === "object") continue;
    out.push({ key, label: key.replace(/_/g, " "), value: String(value) });
  }
  return out;
}

function mapListHit(h) {
  const s = h._source || {};
  const windowDays = Number(s.window_days) || 30;
  const events = Number(s.event_count) || 0;
  return {
    id: h._id,
    entity_type: s.entity_type || "",
    entity_value: s.entity_value || "",
    entity_class: s.entity_class || "",
    dimension: s.dimension || "",
    event_count: events,
    window_days: windowDays,
    daily_avg: events > 0 ? Math.round(events / windowDays) : 0,
    unique_hosts: s.unique_hosts != null ? Number(s.unique_hosts) : null,
    login_failure_count: s.login_failure_count != null ? Number(s.login_failure_count) : null,
    last_seen: s.last_seen || null,
    first_seen: s.first_seen || null,
    model_name: s.model_name || "",
    train_range_label: s.train_range_label || "",
    summary: baselineListSummary(s),
  };
}

const { parsePagination } = require("../../Utils/pagination");

async function listBaselines({ type, q, limit = 40, page = 1, range = "24h" } = {}) {
  const { limit: size, from: skip } = parsePagination({ page, limit });
  // Over-fetch then keep only entities with feature activity in the dashboard range.
  const fetchSize = Math.min(Math.max((skip + size) * 3, 80), 250);
  const must = [];
  if (type && type !== "all") must.push({ term: { entity_type: type } });
  if (q && String(q).trim()) {
    const term = String(q).trim();
    const escaped = term.replace(/[?*\\]/g, "\\$&");
    must.push({
      bool: {
        should: [
          { term: { entity_value: term } },
          { wildcard: { entity_value: `*${escaped}*` } },
        ],
        minimum_should_match: 1,
      },
    });
  }
  const query = {
    bool: {
      ...(must.length ? { must } : { must: [{ match_all: {} }] }),
      must_not: fixtureMustNot(),
    },
  };
  const [list, typesAgg, peers, active] = await Promise.all([
    os.search(os.INDICES.baselines, {
      size: fetchSize,
      query,
      sort: [{ event_count: "desc" }, { last_seen: "desc" }],
      _source: [
        "entity_type",
        "entity_value",
        "entity_class",
        "dimension",
        "event_count",
        "window_days",
        "unique_hosts",
        "login_failure_count",
        "first_seen",
        "last_seen",
        "model_name",
        "train_range_label",
      ],
    }),
    os.search(os.INDICES.baselines, {
      size: 0,
      query: { bool: { must_not: fixtureMustNot() } },
      aggs: { types: { terms: { field: "entity_type", size: 40 } } },
    }),
    os.search(os.INDICES.peerGroups, {
      size: 50,
      _source: ["group_label", "group_type", "member_count", "outlier_count", "peer_group_risk_score", "peer_group_risk_level"],
    }),
    loadActiveEntitySets(range),
  ]);

  const filtered = (list.hits?.hits || [])
    .map(mapListHit)
    .filter((r) => r.entity_value && !isFixtureEntity(r.entity_value))
    .filter((r) => hasFeatureActivity(r.entity_value, r.entity_type, active));
  const rows = filtered.slice(skip, skip + size);
  const byType = (typesAgg.aggregations?.types?.buckets || []).map((b) => ({
    type: b.key,
    count: b.doc_count,
  }));
  const peerHits = os.sourceHits(peers);
  return {
    total: filtered.length,
    byType,
    peerGroups: peerHits.length,
    peerOutliers: peerHits.reduce((s, p) => s + (Number(p.outlier_count) || 0), 0),
    range,
    rows,
  };
}

async function findPeerFor(entityValue, { range = "7d" } = {}) {
  const ev = String(entityValue || "").trim();
  if (!ev) return null;
  try {
    const [resp, active] = await Promise.all([
      os.search(os.INDICES.peerGroups, {
        size: 1,
        query: { term: { members: ev } },
        _source: [
          "group_label",
          "group_type",
          "member_count",
          "outlier_count",
          "outlier_members",
          "peer_group_risk_score",
          "peer_group_risk_level",
          "benchmarks",
          "members",
        ],
      }),
      loadActiveEntitySets(range),
    ]);
    const hit = os.sourceHits(resp)[0];
    if (!hit) return null;
    const members = (hit.members || [])
      .map((m) => String(m || "").trim())
      .filter((m) => m && hasFeatureActivity(m, "user", active));
    const outliers = (hit.outlier_members || [])
      .map((m) => String(m || "").trim())
      .filter((m) => m && hasFeatureActivity(m, "user", active));
    return {
      group_label: hit.group_label || "",
      group_type: hit.group_type || "",
      member_count: members.length || Number(hit.member_count) || 0,
      outlier_count: outliers.length,
      risk_score: hit.peer_group_risk_score ?? null,
      risk_level: hit.peer_group_risk_level || "",
      is_outlier: outliers.includes(ev),
      outlier_members: outliers.slice(0, 12),
      benchmarks: hit.benchmarks || null,
    };
  } catch {
    return null;
  }
}

async function getBaseline(entityType, entityValue) {
  const et = String(entityType || "").trim();
  let ev = String(entityValue || "").trim();
  try {
    // Express may already decode; only decode once more when still percent-encoded.
    if (/%[0-9a-fA-F]{2}/.test(ev)) ev = decodeURIComponent(ev);
  } catch {
    /* keep raw */
  }
  if (!et || !ev) {
    const err = new Error("entity type and value required");
    err.statusCode = 400;
    throw err;
  }
  const resp = await os.search(os.INDICES.baselines, {
    size: 1,
    query: {
      bool: {
        must: [{ term: { entity_type: et } }, { term: { entity_value: ev } }],
      },
    },
    sort: [{ last_seen: "desc" }, { event_count: "desc" }],
  });
  const hit = resp?.hits?.hits?.[0];
  if (!hit) {
    const err = new Error("Baseline not found");
    err.statusCode = 404;
    throw err;
  }
  const src = { id: hit._id, ...(hit._source || {}) };
  const [peer, current, schedule] = await Promise.all([
    findPeerFor(ev),
    lookupCurrentPerformance(et, ev),
    lookupBaselineTrainSchedule(src),
  ]);
  const baselineHourly = hourHistogram24(src.hour_histogram);
  const charts = {
    hourly: {
      labels: HOUR_LABELS,
      baseline: baselineHourly,
      baselineNorm: normalizeBars(baselineHourly),
      current: current.hourly,
      currentNorm: normalizeBars(current.hourly),
      baselineLabel: "Learned pattern (training)",
      currentLabel: "Recent activity (7d)",
    },
  };
  const lastLabel = formatWhen(schedule.last_trained_at) || "unknown";
  const nextLabel = formatWhen(schedule.next_retrain_at) || "unknown";
  const family = entityFamily(src.entity_type);
  const overviewLines =
    family === "execution"
      ? [
          "This baseline describes how often this process, command, or app normally appears — volume and where it runs, not a user login pattern.",
          `Last trained: ${lastLabel}. Next training: ${nextLabel} (every ${schedule.retrain_every_days}d).`,
          src.train_range_label ? `Data window used: ${src.train_range_label}.` : null,
          "Comparisons below contrast that training snapshot with live feature events from the last 7 days.",
        ]
      : family === "session"
        ? [
            "This baseline describes a session’s normal activity shape (volume, hosts, duration) — not an account login profile.",
            `Last trained: ${lastLabel}. Next training: ${nextLabel} (every ${schedule.retrain_every_days}d).`,
            src.train_range_label ? `Data window used: ${src.train_range_label}.` : null,
            "Comparisons below contrast that training snapshot with live feature events from the last 7 days.",
          ]
        : family === "file"
          ? [
              "This baseline describes how a file or hash normally shows up in telemetry (hosts/processes), not user after-hours behavior.",
              `Last trained: ${lastLabel}. Next training: ${nextLabel} (every ${schedule.retrain_every_days}d).`,
              src.train_range_label ? `Data window used: ${src.train_range_label}.` : null,
              "Comparisons below contrast that training snapshot with live feature events from the last 7 days.",
            ]
          : [
              "A baseline is a learned behavior profile for this identity or place (user, host, IP, …).",
              "The analytics engine trained on historical feature events to learn what normal looks like for this entity.",
              `Last trained: ${lastLabel}. Next training: ${nextLabel} (every ${schedule.retrain_every_days}d).`,
              src.train_range_label ? `Data window used: ${src.train_range_label}.` : null,
              "Comparisons below contrast that training snapshot with live feature events from the last 7 days.",
              "Peer group benchmarks show how this entity compares to similar entities in its cluster.",
            ];
  return {
    id: src.id,
    entity_type: src.entity_type || et,
    entity_value: src.entity_value || ev,
    index: os.INDICES.baselines,
    overview: {
      title: "What is a baseline?",
      lines: overviewLines.filter(Boolean),
    },
    top_entities: {
      hosts: Array.isArray(src.top_hosts) ? src.top_hosts.filter(Boolean).slice(0, 8) : [],
      countries: Array.isArray(src.top_countries) ? src.top_countries.filter(Boolean).slice(0, 8) : [],
      processes: Array.isArray(src.top_processes)
        ? src.top_processes.filter(Boolean).slice(0, 8)
        : Array.isArray(src.processes)
          ? src.processes.filter(Boolean).slice(0, 8)
          : [],
      ips: Array.isArray(src.top_ips) ? src.top_ips.filter(Boolean).slice(0, 8) : [],
    },
    summary: readableSummary(src),
    insights: buildInsights(src, current, peer),
    highlights: buildHighlights(src, current, schedule),
    schedule,
    comparisons: buildComparisons(src, current, peer),
    current,
    charts,
    fields: profileFields(src),
    peer,
    raw: src,
  };
}

module.exports = { listBaselines, getBaseline, entityFeatureQuery, featureBoolQuery };
