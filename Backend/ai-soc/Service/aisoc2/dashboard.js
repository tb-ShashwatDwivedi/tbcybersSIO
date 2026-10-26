const os = require("./os");
const { MODULES, MODULE_BY_ID, rangeToGte, rangeToLte, intervalForRange, rangeFields } = require("./modules");
const { isJunkEntity, explainHowFired, incidentScore, alertTitle } = require("./summary");
const { det: df, er: ef, inc: inf, term, terms } = require("./fields");
const { loadActiveEntitySets, hasFeatureActivity } = require("./activeEntities");
const { countDetectionsInWindow, countListableDetections } = require("./alertCounts");
const { buildMitreMustClause } = require("./mitreQuery");
const {
  isReviewableAlertEntity,
  reviewableDetectionMustNot,
  detectionWindowRange,
  bruteForceDetectionMust,
  privilegeEscalationMust,
  incidentLastSeenWindow,
  liveDetectionBoardQuery,
  liveIncidentBoardQuery,
  unreviewedDetectionFilter,
  reviewedDetectionFilter,
  openIncidentFilter,
  closedIncidentFilter,
  unreviewedIncidentFilter,
  mapSourceToIncidentShape,
  openCriticalDetectionFilter,
  openHighDetectionFilter,
  openCriticalIncidentFilter,
  openHighIncidentFilter,
} = require("./alertFilters");

function reviewableDetectionsQuery(timeQuery) {
  return { bool: { must: [timeQuery], must_not: reviewableDetectionMustNot() } };
}

function bucketCount(b) {
  return Number(b?.doc_count) || 0;
}

function severityCountsFromTerms(agg) {
  const out = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const b of agg?.buckets || []) {
    const k = String(b.key || "").toLowerCase();
    const n = bucketCount(b);
    if (k === "critical") out.critical += n;
    else if (k === "high") out.high += n;
    else if (k === "medium") out.medium += n;
    else if (k === "low" || k === "informational" || k === "info") out.low += n;
  }
  return out;
}

function termsMap(agg) {
  const out = {};
  for (const b of agg?.buckets || []) out[b.key] = b;
  return out;
}

function sparkFromHistogram(hist) {
  const buckets = hist?.buckets || [];
  return buckets.map((b) => bucketCount(b));
}

function dateHist(interval, gte, calendar, field = "@timestamp", lte = "now") {
  const body = {
    field,
    min_doc_count: 0,
    extended_bounds: { min: gte, max: lte },
  };
  if (calendar) body.calendar_interval = calendar;
  else if (interval === "1d" || interval === "1w" || interval === "1M")
    body.calendar_interval = interval;
  else body.fixed_interval = interval;
  return { date_histogram: body };
}

function changePercent(trend) {
  if (!trend || trend.length < 2) return 0;
  // Drop leading empty buckets (batch ingest / quiet start of window).
  let start = 0;
  while (start < trend.length - 1 && trend[start] === 0) start++;
  const sliced = trend.slice(start);
  if (sliced.length < 2) return 0;
  const mid = Math.floor(sliced.length / 2);
  if (mid < 1) return 0;
  const prev = sliced.slice(0, mid).reduce((a, b) => a + b, 0) / mid;
  const next = sliced.slice(mid).reduce((a, b) => a + b, 0) / (sliced.length - mid);
  // One half empty ⇒ no meaningful trend (avoids fake +100% / -100% on sparse modules).
  if (prev === 0 || next === 0) return 0;
  return Math.round(((next - prev) / prev) * 1000) / 10;
}

/** Prefer the richer timeline (risk usually has multi-day history; detections are short-lived). */
function pickTrend(detTrend, riskTrend) {
  const d = detTrend || [];
  const r = riskTrend || [];
  if (changePercent(r) !== 0) return r;
  if (changePercent(d) !== 0) return d;
  if (r.some((v) => v > 0)) return r;
  return d;
}

function kpiStatus(widget, value, target) {
  if (widget === "counter") {
    if (value >= target * 1.4) return "critical";
    if (value >= target) return "warning";
    return "normal";
  }
  if (widget === "percentage") {
    if (value > target * 1.5) return "critical";
    if (value > target) return "warning";
    return "normal";
  }
  if (value + 5 < target) return "warning";
  return "normal";
}

function trendDirection(change, widget) {
  if (widget === "gauge") return change >= 0 ? "up" : "down";
  if (widget === "percentage") return change >= 0 ? "up" : "down";
  return change >= 0 ? "up" : "down";
}

function isFixtureEntity(value) {
  const s = String(value || "").toLowerCase();
  return (
    s.startsWith("smoke.") ||
    s.startsWith("dummy.") ||
    s.startsWith("dummy-") ||
    s.startsWith("raritytest_") ||
    s.startsWith("catalogqa_") ||
    s.endsWith(".corp.local")
  );
}

function isMachineHost(value) {
  const s = String(value || "").trim();
  return /\$\s*$/.test(s) || /^T-LT-/i.test(s) || /^T-SRV-/i.test(s);
}

function isIpLike(value) {
  const s = String(value || "").trim();
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(s) || s.includes(":");
}

function incidentBucket(row) {
  const t = String(row.entityType || row.entity_type || "").toLowerCase();
  const ent = row.entity || row.entity_value || "";
  if (["source_ip", "destination_ip", "ip"].includes(t) || /^\d{1,3}(\.\d{1,3}){3}$/.test(ent)) return "ip";
  if (t === "host" || t === "host_ip" || isMachineHost(ent)) return "host";
  if (t === "process" || t === "process_pair" || t === "process_name" || /\.(exe|dll|bin)(\b|$)/i.test(ent)) {
    return "process";
  }
  return "user";
}

function fixtureMustNot() {
  // entity-risk / detections store entity_value as text+.keyword
  const f = ef("entity_value");
  return [
    { prefix: { [f]: "smoke." } },
    { prefix: { [f]: "dummy." } },
    { prefix: { [f]: "DUMMY-" } },
    { prefix: { [f]: "dummy-" } },
    { prefix: { [f]: "raritytest_" } },
    { wildcard: { [f]: "*.corp.local" } },
  ];
}

const TOP_ENTITY_MIN_SCORE = Number(process.env.TOP_ENTITY_MIN_SCORE) || 1;
const RISKY_ENTITY_MIN_SCORE = Number(process.env.RISKY_ENTITY_MIN_SCORE) || 30;

const HOST_RISK_SOURCE = [
  "entity_value",
  "risk_score",
  "risk_level",
  "detection_count",
  "detector_count",
  "modules",
  "detectors_triggered",
  "entity_class",
  "explanation",
  "first_seen",
  "last_seen",
];

function topEntityScoreFilter() {
  return { range: { risk_score: { gte: TOP_ENTITY_MIN_SCORE } } };
}

function riskyEntityScoreFilter() {
  return { range: { risk_score: { gte: RISKY_ENTITY_MIN_SCORE } } };
}

function filterHostRiskHits(hits) {
  return hits
    .filter(
      (h) =>
        h.entity_value &&
        !isFixtureEntity(h.entity_value) &&
        !isJunkEntity(h.entity_value)
    )
    .slice(0, 10);
}

/** Risk score shown when detections are volume-capped (score=0 but still fired). */
function effectiveDetectionScore(src) {
  const score = Number(src?.score);
  if (score > 0) return score;
  const conf = Number(src?.confidence_score);
  const boost = Number(src?.evidence?.priority_boost || 0);
  if (src?.volume_score_capped && conf > 0) return Math.round((conf + boost) * 10) / 10;
  const raw = Number(src?.raw_score ?? src?.detector_score);
  const dampen = Number(src?.adaptive_profile?.score_dampen || 0);
  if (raw > 0 && dampen > 0 && dampen < 1) return Math.round(raw * dampen * 10) / 10;
  if (raw > 0) return Math.round(raw * 10) / 10;
  return 0;
}

function riskLevelFromScore(score) {
  if (score >= 70) return "high";
  if (score >= 40) return "medium";
  if (score > 0) return "low";
  return "informational";
}

/** Entity-risk level lags score after dampening / rescoring — rank from displayed score. */
function displayRiskLevel(score, storedLevel) {
  const fromScore = riskLevelFromScore(score);
  const stored = String(storedLevel || "").toLowerCase();
  const rank = { critical: 4, high: 3, medium: 2, low: 1, informational: 0, info: 0 };
  if ((rank[fromScore] || 0) >= (rank[stored] || 0)) return fromScore;
  return stored || fromScore;
}

/** Prefer entity-risk aggregate for ranking/display. Live detection max is often
 * pinned at the weak-signal cap (68) for every busy user — Math.max made the
 * Top Risky list look identical. Live scores only fill in when entity-risk is missing. */
function preferEntityRiskScore(entityScore, liveScore) {
  const er = Number(entityScore) || 0;
  const live = Number(liveScore) || 0;
  if (er > 0) return er;
  return live;
}

/** Panel score from entity-risk only. Detection max (~74.5) is shared across busy users — never use it here. */
function topUserPanelScore(entityRiskRow, windowRow) {
  const er = Number(entityRiskRow?.risk_score) || 0;
  if (er > 0) {
    const detN = Math.max(
      Number(entityRiskRow.detection_count) || 0,
      Number(windowRow?.detection_count) || 0
    );
    const sigN = Math.max(
      (entityRiskRow.detectors_triggered || []).length,
      (windowRow?.detectors_triggered || []).length
    );
    const bump = Math.min(0.25, detN * 0.008 + sigN * 0.012);
    return Math.round((er + bump) * 100) / 100;
  }
  const fallback = Number(windowRow?.window_score) || 0;
  return Math.round(fallback * 10) / 10;
}

/** Per-host max score + top detector names from detections in the dashboard window. */
async function hostDetectionSummary(timeQuery, hostNames) {
  if (!hostNames.length) return new Map();
  const resp = await os.search(os.INDICES.detections, {
    size: Math.min(hostNames.length * 20, 250),
    query: {
      bool: {
        must: [timeQuery, terms(df, "entity_value", hostNames)],
        must_not: fixtureMustNot(),
      },
    },
    sort: [{ "@timestamp": "desc" }],
    _source: [
      "entity_value",
      "detector_name",
      "score",
      "raw_score",
      "detector_score",
      "confidence_score",
      "volume_score_capped",
      "adaptive_profile",
      "evidence",
      "risk_level",
      "severity",
    ],
  });
  const byHost = new Map();
  for (const d of os.sourceHits(resp)) {
    const host = String(d.entity_value || "").trim();
    if (!host) continue;
    const eff = effectiveDetectionScore(d);
    const det = String(d.detector_name || "").trim();
    const row = byHost.get(host) || { score: 0, signals: new Map() };
    row.score = Math.max(row.score, eff);
    if (det) {
      const prev = row.signals.get(det) || 0;
      if (eff >= prev) row.signals.set(det, eff);
    }
    byHost.set(host, row);
  }
  const out = new Map();
  for (const [host, row] of byHost) {
    const signals = [...row.signals.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([name]) => name)
      .slice(0, 5);
    out.set(host, {
      score: row.score,
      level: riskLevelFromScore(row.score),
      signals,
    });
  }
  return out;
}

/** Map IPs → hostnames seen on those IPs in feature logs (detections attach to hosts, not IPs). */
async function hostsForIps(timeQuery, ips) {
  if (!ips.length) return new Map();
  const resp = await os.search(os.INDICES.features, {
    size: 0,
    query: {
      bool: {
        must: [timeQuery],
        should: ips.map((ip) => ({ term: { "host.ip": ip } })),
        minimum_should_match: 1,
      },
    },
    aggs: {
      pairs: {
        terms: { field: "host.ip", size: Math.min(ips.length, 30) },
        aggs: { hosts: { terms: { field: "host.name", size: 3 } } },
      },
    },
  });
  const out = new Map();
  for (const b of resp.aggregations?.pairs?.buckets || []) {
    const ip = String(b.key || "").trim();
    const hosts = (b.hosts?.buckets || []).map((h) => String(h.key || "").trim()).filter(Boolean);
    if (ip && hosts.length) out.set(ip, hosts);
  }
  return out;
}

/** Score IPs via linked host detections (and any direct IP entity_value hits). */
async function ipDetectionSummary(timeQuery, ips) {
  if (!ips.length) return new Map();
  const ipToHosts = await hostsForIps(timeQuery, ips);
  const allHosts = [...new Set([...ipToHosts.values()].flat())];
  const out = new Map();
  if (allHosts.length) {
    const hostSummary = await hostDetectionSummary(timeQuery, allHosts);
    for (const [ip, hosts] of ipToHosts) {
      let best = { score: 0, level: "informational", signals: [] };
      for (const h of hosts) {
        const s = hostSummary.get(h);
        if (s && (s.score > best.score || (!best.signals.length && s.signals?.length))) {
          best = s;
        }
      }
      if (best.signals.length) out.set(ip, best);
    }
  }
  const direct = await hostDetectionSummary(timeQuery, ips);
  for (const ip of ips) {
    const s = direct.get(ip);
    if (!s?.signals?.length) continue;
    const prev = out.get(ip);
    if (!prev || s.score > prev.score) out.set(ip, s);
  }
  return out;
}

/** When entity-risk has no IP rows, rank IPs from feature logs + live detections on linked hosts. */
async function fallbackActiveIps(timeQuery, activeForCards) {
  const resp = await os.search(os.INDICES.features, {
    size: 0,
    query: { bool: { must: [timeQuery], must_not: fixtureMustNot() } },
    aggs: {
      host_ips: { terms: { field: "host.ip", size: 20 } },
      source_ips: { terms: { field: "source.ip", size: 20 } },
      dest_ips: { terms: { field: "destination.ip", size: 15 } },
    },
  });
  const names = [];
  const seen = new Set();
  for (const key of ["host_ips", "source_ips", "dest_ips"]) {
    for (const b of resp.aggregations?.[key]?.buckets || []) {
      const ip = String(b.key || "").trim();
      if (!ip || seen.has(ip) || !isIpLike(ip) || isJunkEntity(ip) || isFixtureEntity(ip)) continue;
      if (activeForCards && !hasFeatureActivity(ip, "source_ip", activeForCards)) continue;
      seen.add(ip);
      names.push(ip);
    }
  }
  if (!names.length) return [];
  const detSummary = await ipDetectionSummary(timeQuery, names.slice(0, 20));
  return names
    .map((ip) => {
      const sum = detSummary.get(ip);
      const score = Number(sum?.score) || 0;
      if (score < TOP_ENTITY_MIN_SCORE || !sum?.signals?.length) return null;
      return {
        entity_value: ip,
        entity_type: "source_ip",
        risk_score: score,
        risk_level: sum.level || riskLevelFromScore(score),
        detection_count: sum.signals.length,
        modules: [],
        detectors_triggered: sum.signals,
        entity_class: "active_in_window",
      };
    })
    .filter(Boolean)
    .sort((a, b) => (Number(b.risk_score) || 0) - (Number(a.risk_score) || 0))
    .slice(0, 10);
}

/** Top users for the selected dashboard window — detections index only. */
async function userDetectionWindowRank(timeQuery, limit = 200) {
  const resp = await os.search(os.INDICES.detections, {
    size: 0,
    query: {
      bool: {
        must: [timeQuery, term(df, "entity_type", "user")],
        must_not: fixtureMustNot(),
      },
    },
    aggs: {
      user_count: { cardinality: { field: df("entity_value"), precision_threshold: 40000 } },
      users: {
        terms: { field: df("entity_value"), size: limit, order: { max_score: "desc" } },
        aggs: {
          max_score: { max: { field: df("score") } },
          detectors: { terms: { field: df("detector_name"), size: 8 } },
          modules: { terms: { field: df("module"), size: 5 } },
          sample: {
            top_hits: {
              size: 1,
              sort: [{ score: "desc" }, { "@timestamp": "desc" }],
              _source: [
                "score",
                "raw_score",
                "detector_score",
                "confidence_score",
                "volume_score_capped",
                "adaptive_profile",
                "evidence",
              ],
            },
          },
        },
      },
    },
  });
  const rows = [];
  for (const b of resp.aggregations?.users?.buckets || []) {
    const name = String(b.key || "").trim();
    if (!name) continue;
    const hit = b.sample?.hits?.hits?.[0]?._source;
    const windowScore = hit ? effectiveDetectionScore(hit) : Number(b.max_score?.value) || 0;
    rows.push({
      entity_value: name,
      window_score: Math.round(windowScore * 10) / 10,
      detection_count: bucketCount(b),
      detectors_triggered: (b.detectors?.buckets || []).map((x) => x.key).filter(Boolean),
      modules: (b.modules?.buckets || []).map((x) => x.key).filter(Boolean),
    });
  }
  const total = Number(resp.aggregations?.user_count?.value);
  return {
    rows,
    total: Number.isFinite(total) && total >= 0 ? total : rows.length,
  };
}

/** Top IPs for the dashboard window — detections index (entity-risk often has no IP docs). */
async function ipDetectionWindowRank(timeQuery, limit = 40) {
  const resp = await os.search(os.INDICES.detections, {
    size: 0,
    query: {
      bool: {
        must: [timeQuery, terms(df, "entity_type", ["source_ip", "destination_ip", "ip", "host_ip"])],
        must_not: fixtureMustNot(),
      },
    },
    aggs: {
      ip_count: { cardinality: { field: df("entity_value"), precision_threshold: 40000 } },
      ips: {
        terms: { field: df("entity_value"), size: limit, order: { max_score: "desc" } },
        aggs: {
          max_score: { max: { field: df("score") } },
          detectors: { terms: { field: df("detector_name"), size: 8 } },
          modules: { terms: { field: df("module"), size: 5 } },
          types: { terms: { field: df("entity_type"), size: 3 } },
          sample: {
            top_hits: {
              size: 1,
              sort: [{ score: "desc" }, { "@timestamp": "desc" }],
              _source: [
                "score",
                "raw_score",
                "detector_score",
                "confidence_score",
                "volume_score_capped",
                "adaptive_profile",
                "evidence",
                "entity_type",
              ],
            },
          },
        },
      },
    },
  });
  const rows = [];
  for (const b of resp.aggregations?.ips?.buckets || []) {
    const ip = String(b.key || "").trim();
    if (!ip || !isIpLike(ip) || isJunkEntity(ip) || isFixtureEntity(ip)) continue;
    const hit = b.sample?.hits?.hits?.[0]?._source;
    const windowScore = hit ? effectiveDetectionScore(hit) : Number(b.max_score?.value) || 0;
    if (windowScore <= 0) continue;
    const et = (b.types?.buckets?.[0]?.key || hit?.entity_type || "source_ip").toString();
    rows.push({
      entity_value: ip,
      entity_type: et,
      window_score: Math.round(windowScore * 10) / 10,
      detection_count: bucketCount(b),
      detectors_triggered: (b.detectors?.buckets || []).map((x) => x.key).filter(Boolean),
      modules: (b.modules?.buckets || []).map((x) => x.key).filter(Boolean),
    });
  }
  const total = Number(resp.aggregations?.ip_count?.value);
  return {
    rows,
    total: Number.isFinite(total) && total >= 0 ? total : rows.length,
  };
}

function mapWindowUserHitRow(win, erUserByName) {
  const name = String(win.entity_value || "").trim();
  if (!name || isFixtureEntity(name) || isMachineHost(name)) return null;
  const u = erUserByName.get(name);
  const detN = Number(win.detection_count) || 0;
  let score = u ? topUserPanelScore(u, win) : Math.round((Number(win.window_score) || 0) * 10) / 10;
  if (score <= 0 && detN <= 0) return null;
  if (score <= 0) score = Math.round(Math.min(9.9, detN * 0.05) * 10) / 10 || 0.1;
  const level = String(u?.risk_level || displayRiskLevel(score, u?.risk_level || null)).toLowerCase();
  return {
    ...(u || {}),
    entity_value: name,
    risk_score: score,
    display_score: score,
    risk_level: level,
    detection_count: detN,
    detectors_triggered: win.detectors_triggered,
    modules: win.modules?.length ? win.modules : u?.modules || [],
  };
}

function sortUserHits(a, b) {
  return (
    (Number(b.display_score) || 0) - (Number(a.display_score) || 0) ||
    (Number(b.detection_count) || 0) - (Number(a.detection_count) || 0) ||
    String(a.entity_value).localeCompare(b.entity_value)
  );
}

function rosterRowFromUserHit(u) {
  return {
    name: u.entity_value,
    score: Number(u.display_score ?? u.risk_score) || 0,
    level: String(u.risk_level || "").toLowerCase(),
    detections: Number(u.detection_count) || 0,
    modules: u.modules || [],
  };
}

function rosterRowFromEntityRiskUser(u) {
  const score = Number(u.risk_score) || 0;
  return {
    name: u.entity_value,
    score,
    level: String(u.risk_level || displayRiskLevel(score, u.risk_level || null)).toLowerCase(),
    detections: Number(u.detection_count) || 0,
    modules: u.modules || [],
  };
}

function riskyUsersEntityRiskQuery(gte, lte) {
  return {
    bool: {
      must: [
        term(ef, "entity_type", "user"),
        { range: { last_seen: { gte, lte } } },
        riskyEntityScoreFilter(),
      ],
      must_not: fixtureMustNot(),
    },
  };
}

function riskyHostsEntityRiskQuery(gte, lte) {
  return {
    bool: {
      must: [
        term(ef, "entity_type", "host"),
        { range: { last_seen: { gte, lte } } },
        riskyEntityScoreFilter(),
      ],
      must_not: fixtureMustNot(),
    },
  };
}

function riskyIpsEntityRiskQuery(gte, lte) {
  return {
    bool: {
      must: [
        terms(ef, "entity_type", ["source_ip", "destination_ip", "ip", "host_ip"]),
        { range: { last_seen: { gte, lte } } },
        riskyEntityScoreFilter(),
      ],
      must_not: fixtureMustNot(),
    },
  };
}

function rosterRowFromEntityRiskHost(row) {
  const score = Number(row.risk_score) || 0;
  return {
    name: row.entity_value,
    score,
    level: String(row.risk_level || displayRiskLevel(score, row.risk_level || null)).toLowerCase(),
    detections: Number(row.detection_count) || 0,
    modules: row.modules || [],
    reason: whyFromDetectors(row.modules, row.detectors_triggered, row.entity_class),
  };
}

function rosterRowFromEntityRiskIp(row) {
  const score = Number(row.risk_score) || 0;
  const kind = String(row.entity_type || "").replace(/_/g, " ");
  return {
    name: row.entity_value,
    score,
    level: String(row.risk_level || displayRiskLevel(score, row.risk_level || null)).toLowerCase(),
    reason: whyFromDetectors(row.modules, row.detectors_triggered, kind || row.entity_class),
  };
}

/** KPI card + drill SSOT — entity-risk row → panel host shape. */
function kpiPanelHostFromEr(row) {
  const score = Math.round((Number(row.risk_score) || 0) * 10) / 10;
  return {
    hostname: row.entity_value,
    ip: "",
    score,
    level: displayRiskLevel(score, row.risk_level),
    signals: row.detectors_triggered || [],
    why: whyFromDetectors(row.modules, row.detectors_triggered, row.entity_class),
    threats: Number(row.detection_count) || 0,
    modules: row.modules || [],
  };
}

/** KPI card + drill SSOT — entity-risk row → panel IP shape. */
function kpiPanelIpFromEr(row) {
  const score = Math.round((Number(row.risk_score) || 0) * 10) / 10;
  const kind = String(row.entity_type || "").replace(/_/g, " ");
  return {
    ip: row.entity_value,
    score,
    level: displayRiskLevel(score, row.risk_level),
    threats: Number(row.detection_count) || 0,
    why: whyFromDetectors(row.modules, row.detectors_triggered, kind || row.entity_class),
    modules: row.modules || [],
  };
}

/** Ranked risky users for KPI drill-down (paginated). */
async function loadRiskyUserHits(timeQuery, topUsersErHits = []) {
  const userWindow = await userDetectionWindowRank(timeQuery, 500);
  const windowUserRows = userWindow.rows;
  const erUserByName = new Map();
  for (const u of topUsersErHits || []) {
    if (u.entity_value) erUserByName.set(u.entity_value, u);
  }
  if (windowUserRows.length) {
    const erBatch = await loadEntityRiskForUsers(windowUserRows.map((r) => r.entity_value));
    for (const [name, row] of erBatch) erUserByName.set(name, row);
  }
  const allUserHits = windowUserRows.map((win) => mapWindowUserHitRow(win, erUserByName)).filter(Boolean).sort(sortUserHits);
  return { allUserHits };
}

async function getRiskyHostsRoster(range = "24h", { page = 1, limit = 50 } = {}) {
  const gte = rangeToGte(range);
  const lte = rangeToLte(range);
  const query = riskyHostsEntityRiskQuery(gte, lte);
  const pg = Math.max(1, Number(page) || 1);
  const lim = Math.min(100, Math.max(1, Number(limit) || 50));
  const from = (pg - 1) * lim;
  const [listResp, countResp] = await Promise.all([
    os.search(os.INDICES.entityRisk, {
      from,
      size: lim,
      query,
      sort: [{ risk_score: "desc" }],
      _source: HOST_RISK_SOURCE,
    }),
    os.count(os.INDICES.entityRisk, { query }),
  ]);
  const total = Number(countResp?.count) || 0;
  const hosts = os.sourceHits(listResp).map(rosterRowFromEntityRiskHost);
  return {
    total,
    page: pg,
    limit: lim,
    totalPages: total ? Math.ceil(total / lim) : 0,
    hosts,
  };
}

async function getRiskyIpsRoster(range = "24h", { page = 1, limit = 50 } = {}) {
  const gte = rangeToGte(range);
  const lte = rangeToLte(range);
  const query = riskyIpsEntityRiskQuery(gte, lte);
  const pg = Math.max(1, Number(page) || 1);
  const lim = Math.min(100, Math.max(1, Number(limit) || 50));
  const from = (pg - 1) * lim;
  const [listResp, countResp] = await Promise.all([
    os.search(os.INDICES.entityRisk, {
      from,
      size: lim,
      query,
      sort: [{ risk_score: "desc" }],
      _source: [
        "entity_value",
        "entity_type",
        "risk_score",
        "risk_level",
        "detection_count",
        "modules",
        "detectors_triggered",
        "entity_class",
      ],
    }),
    os.count(os.INDICES.entityRisk, { query }),
  ]);
  const total = Number(countResp?.count) || 0;
  const ips = os.sourceHits(listResp).map(rosterRowFromEntityRiskIp);
  return {
    total,
    page: pg,
    limit: lim,
    totalPages: total ? Math.ceil(total / lim) : 0,
    ips,
  };
}

async function getRiskyUsersRoster(range = "24h", { page = 1, limit = 50 } = {}) {
  const gte = rangeToGte(range);
  const lte = rangeToLte(range);
  const query = riskyUsersEntityRiskQuery(gte, lte);
  const pg = Math.max(1, Number(page) || 1);
  const lim = Math.min(100, Math.max(1, Number(limit) || 50));
  const activeForCards = await loadActiveEntitySets(range);
  const fetchSize = Math.min(500, Math.max(lim * pg * 3, 100));
  const listResp = await os.search(os.INDICES.entityRisk, {
    from: 0,
    size: fetchSize,
    query,
    sort: [{ risk_score: "desc" }],
    _source: [
      "entity_value",
      "risk_score",
      "risk_level",
      "detection_count",
      "modules",
      "detectors_triggered",
    ],
  });
  const users = os.sourceHits(listResp)
    .map(rosterRowFromEntityRiskUser)
    .filter((u) => hasFeatureActivity(u.name, "user", activeForCards));
  const total = users.length;
  const from = (pg - 1) * lim;
  return {
    total,
    page: pg,
    limit: lim,
    totalPages: total ? Math.ceil(total / lim) : 0,
    users: users.slice(from, from + lim),
  };
}

/** Entity-risk rows for users seen in the detection window (not only top-40 global). */
async function loadEntityRiskForUsers(names) {
  const uniq = [...new Set((names || []).map((n) => String(n).trim()).filter(Boolean))];
  if (!uniq.length) return new Map();
  const resp = await os.search(os.INDICES.entityRisk, {
    size: Math.min(uniq.length, 200),
    query: {
      bool: {
        must: [term(ef, "entity_type", "user"), terms(ef, "entity_value", uniq)],
        must_not: fixtureMustNot(),
      },
    },
    _source: [
      "entity_value",
      "risk_score",
      "risk_level",
      "detection_count",
      "detector_count",
      "modules",
      "detectors_triggered",
      "entity_class",
      "explanation",
      "first_seen",
      "last_seen",
    ],
  });
  return new Map(
    os.sourceHits(resp).filter((u) => u.entity_value).map((u) => [u.entity_value, u])
  );
}

function bruteForceDetectionBool(timeQuery) {
  return {
    bool: {
      must: [timeQuery, bruteForceDetectionMust()],
      must_not: fixtureMustNot(),
    },
  };
}

/** MITRE T1110 / login-failure brute-force detections for KPI #14 + detail panel. */
async function loadBruteForcePanel(timeQuery, limit = 8) {
  const query = bruteForceDetectionBool(timeQuery);
  const [listResp, countResp] = await Promise.all([
    os.search(os.INDICES.detections, {
      size: limit,
      query,
      sort: [{ score: "desc" }, { "@timestamp": "desc" }],
      _source: [
        "@timestamp",
        "event_time",
        "title",
        "detector_name",
        "severity",
        "entity_value",
        "entity_type",
        "module",
      ],
    }),
    os.search(os.INDICES.detections, { size: 0, track_total_hits: true, query }),
  ]);
  const items = os
    .sourceHits(listResp)
    .filter((d) => d.entity_value && !isJunkEntity(d.entity_value) && !isFixtureEntity(d.entity_value))
    .map((d) => ({
      id: d.id,
      time: d.event_time || d["@timestamp"],
      event: d.title || `${d.detector_name || "Brute force"} · ${d.entity_value || ""}`.trim(),
      severity: d.severity || "medium",
      module: d.module,
      entity_value: d.entity_value,
      entity_type: d.entity_type,
      detector_name: d.detector_name,
    }));
  return { total: os.hitsTotal(countResp), items };
}

function privilegeEscalationBool(timeQuery) {
  return {
    bool: {
      must: [timeQuery, privilegeEscalationMust()],
      must_not: fixtureMustNot(),
    },
  };
}

/** T1548 / privilege-abuse detections for KPI #15 + detail panel. */
async function loadPrivilegeEscalationPanel(timeQuery, limit = 8) {
  const query = privilegeEscalationBool(timeQuery);
  const [listResp, countResp] = await Promise.all([
    os.search(os.INDICES.detections, {
      size: limit,
      query,
      sort: [{ score: "desc" }, { "@timestamp": "desc" }],
      _source: [
        "@timestamp",
        "event_time",
        "title",
        "detector_name",
        "severity",
        "entity_value",
        "entity_type",
        "module",
      ],
    }),
    os.search(os.INDICES.detections, { size: 0, track_total_hits: true, query }),
  ]);
  const items = os
    .sourceHits(listResp)
    .filter((d) => d.entity_value && !isJunkEntity(d.entity_value) && !isFixtureEntity(d.entity_value))
    .map((d) => ({
      id: d.id,
      time: d.event_time || d["@timestamp"],
      event: d.title || `${d.detector_name || "Privilege abuse"} · ${d.entity_value || ""}`.trim(),
      severity: d.severity || "medium",
      module: d.module,
      entity_value: d.entity_value,
      entity_type: d.entity_type,
      detector_name: d.detector_name,
    }));
  return { total: os.hitsTotal(countResp), items };
}

/** behavior_analysis + peer_group_analysis · user — KPI #11 panel. */
async function loadUnusualUserActivities(timeQuery, limit = 50) {
  const resp = await os.search(os.INDICES.detections, {
    size: limit,
    track_total_hits: true,
    query: {
      bool: {
        must: [
          timeQuery,
          terms(df, "module", ["behavior_analysis", "peer_group_analysis"]),
          term(df, "entity_type", "user"),
        ],
        must_not: reviewableDetectionMustNot(),
      },
    },
    sort: [
      { event_time: { order: "desc", missing: "_last", unmapped_type: "date" } },
      { "@timestamp": "desc" },
    ],
    _source: [
      "@timestamp",
      "event_time",
      "title",
      "detector_name",
      "reason",
      "explanation",
      "severity",
      "entity_value",
      "entity_type",
      "module",
    ],
  });
  const items = os
    .sourceHits(resp)
    .filter((d) => d.entity_value && !isJunkEntity(d.entity_value) && !isFixtureEntity(d.entity_value))
    .map((d) => ({
      id: d.id,
      time: d.event_time || d["@timestamp"],
      event: alertTitle(d),
      severity: d.severity || "high",
      module: d.module,
      entity_value: d.entity_value,
      detector_name: d.detector_name,
    }));
  return { total: os.hitsTotal(resp) || items.length, items };
}

/** High severity event_rarity detections for KPI #13 + detail panel (detections only). */
async function loadHighRiskRareEvents(timeQuery, limit = 12) {
  const query = {
    bool: {
      must: [
        timeQuery,
        term(df, "module", "event_rarity"),
        term(df, "severity", "high"),
      ],
      must_not: reviewableDetectionMustNot(),
    },
  };
  const [listResp, countResp] = await Promise.all([
    os.search(os.INDICES.detections, {
      size: limit,
      query,
      sort: [{ score: "desc" }, { "@timestamp": "desc" }],
      _source: [
        "@timestamp",
        "event_time",
        "title",
        "detector_name",
        "severity",
        "entity_value",
        "entity_type",
        "module",
      ],
    }),
    os.count(os.INDICES.detections, { query }),
  ]);
  const items = os
    .sourceHits(listResp)
    .filter((d) => d.entity_value && isReviewableAlertEntity(d))
    .map((d) => ({
      id: d.id,
      time: d.event_time || d["@timestamp"],
      event:
        d.title ||
        `${d.detector_name || "Rare event"}${d.entity_value ? ` · ${d.entity_value}` : ""}`.trim(),
      severity: d.severity || "high",
      module: d.module,
      entity_value: d.entity_value,
      detector_name: d.detector_name,
    }));
  return { total: Number(countResp?.count) || items.length, items };
}

/** Hosts with detections in the window when entity-risk host list is thin. */
async function fallbackActiveHosts(timeQuery) {
  const resp = await os.search(os.INDICES.detections, {
    size: 0,
    query: {
      bool: {
        must: [timeQuery, term(df, "entity_type", "host")],
        must_not: fixtureMustNot(),
      },
    },
    aggs: {
      hosts: {
        terms: { field: df("entity_value"), size: 20, order: { max_score: "desc" } },
        aggs: {
          max_score: { max: { field: df("score") } },
          sample: {
            top_hits: {
              size: 1,
              _source: ["evidence", "host"],
            },
          },
        },
      },
    },
  });
  const buckets = (resp.aggregations?.hosts?.buckets || []).filter(
    (b) => b.key && !isFixtureEntity(b.key) && !isJunkEntity(b.key) && !/^\s*$/.test(String(b.key))
  );
  if (!buckets.length) return [];

  const names = buckets.map((b) => b.key);
  const ipByName = {};
  for (const b of buckets) {
    const src = b.sample?.hits?.hits?.[0]?._source;
    const ev = src?.evidence || {};
    const ip =
      ev.host_ip ||
      ev.source_ip ||
      src?.host?.ip ||
      (typeof src?.host === "string" ? src.host : "") ||
      "";
    if (ip) ipByName[b.key] = String(ip);
  }
  const [erResp, detSummary] = await Promise.all([
    os.search(os.INDICES.entityRisk, {
      size: names.length,
      query: {
        bool: {
          must: [term(ef, "entity_type", "host"), terms(ef, "entity_value", names)],
          must_not: fixtureMustNot(),
        },
      },
      _source: HOST_RISK_SOURCE,
    }),
    hostDetectionSummary(timeQuery, names),
  ]);

  const erMap = new Map(os.sourceHits(erResp).map((h) => [h.entity_value, h]));

  return buckets
    .map((b) => {
      const er = erMap.get(b.key);
      const sum = detSummary.get(b.key);
      const score = preferEntityRiskScore(er?.risk_score, sum?.score);
      if (er) {
        return {
          ...er,
          risk_score: score || er.risk_score,
          risk_level: er.risk_level || sum?.level || riskLevelFromScore(score),
          detectors_triggered: sum?.signals || er.detectors_triggered || [],
          _host_ip: ipByName[b.key] || "",
        };
      }
      return {
        entity_value: b.key,
        risk_score: score,
        risk_level: sum?.level || riskLevelFromScore(score),
        detection_count: b.doc_count,
        modules: [],
        detectors_triggered: sum?.signals || [],
        entity_class: "active_in_window",
        _host_ip: ipByName[b.key] || "",
      };
    })
    .filter((h) => (Number(h.risk_score) || 0) > 0)
    .sort((a, b) => (Number(b.risk_score) || 0) - (Number(a.risk_score) || 0))
    .slice(0, 10);
}

/** Board window: incidents active in range (`tbsiem-incidents-v8` · last_seen). */
function incidentInWindowQuery(gte, lte = "now") {
  return incidentLastSeenWindow(gte, lte);
}

// ponytail: static subset of Enterprise ATT&CK; unknown IDs fall back to the raw ID. Load MITRE STIX bundle if full coverage needed.
const MITRE_NAMES = {
  T1001: "Data Obfuscation",
  T1003: "OS Credential Dumping",
  T1005: "Data from Local System",
  T1007: "System Service Discovery",
  T1010: "Application Window Discovery",
  T1012: "Query Registry",
  T1016: "System Network Configuration Discovery",
  T1018: "Remote System Discovery",
  T1020: "Automated Exfiltration",
  T1021: "Remote Services",
  T1027: "Obfuscated Files or Information",
  T1033: "System Owner/User Discovery",
  T1036: "Masquerading",
  T1037: "Boot or Logon Initialization Scripts",
  T1039: "Data from Network Shared Drive",
  T1040: "Network Sniffing",
  T1041: "Exfiltration Over C2 Channel",
  T1046: "Network Service Discovery",
  T1047: "Windows Management Instrumentation",
  T1048: "Exfiltration Over Alternative Protocol",
  T1049: "System Network Connections Discovery",
  T1053: "Scheduled Task/Job",
  T1055: "Process Injection",
  T1056: "Input Capture",
  T1057: "Process Discovery",
  T1059: "Command and Scripting Interpreter",
  T1068: "Exploitation for Privilege Escalation",
  T1069: "Permission Groups Discovery",
  T1070: "Indicator Removal",
  T1071: "Application Layer Protocol",
  T1072: "Software Deployment Tools",
  T1074: "Data Staged",
  T1078: "Valid Accounts",
  T1082: "System Information Discovery",
  T1083: "File and Directory Discovery",
  T1087: "Account Discovery",
  T1090: "Proxy",
  T1095: "Non-Application Layer Protocol",
  T1098: "Account Manipulation",
  T1105: "Ingress Tool Transfer",
  T1106: "Native API",
  T1110: "Brute Force",
  T1112: "Modify Registry",
  T1113: "Screen Capture",
  T1114: "Email Collection",
  T1119: "Automated Collection",
  T1120: "Peripheral Device Discovery",
  T1123: "Audio Capture",
  T1124: "System Time Discovery",
  T1133: "External Remote Services",
  T1134: "Access Token Manipulation",
  T1135: "Network Share Discovery",
  T1136: "Create Account",
  T1140: "Deobfuscate/Decode Files or Information",
  T1185: "Browser Session Hijacking",
  T1189: "Drive-by Compromise",
  T1190: "Exploit Public-Facing Application",
  T1195: "Supply Chain Compromise",
  T1197: "BITS Jobs",
  T1199: "Trusted Relationship",
  T1201: "Password Policy Discovery",
  T1203: "Exploitation for Client Execution",
  T1204: "User Execution",
  T1210: "Exploitation of Remote Services",
  T1218: "System Binary Proxy Execution",
  T1219: "Remote Access Software",
  T1222: "File and Directory Permissions Modification",
  T1482: "Domain Trust Discovery",
  T1484: "Domain or Tenant Policy Modification",
  T1485: "Data Destruction",
  T1486: "Data Encrypted for Impact",
  T1489: "Service Stop",
  T1490: "Inhibit System Recovery",
  T1496: "Resource Hijacking",
  T1497: "Virtualization/Sandbox Evasion",
  T1498: "Network Denial of Service",
  T1499: "Endpoint Denial of Service",
  T1505: "Server Software Component",
  T1518: "Software Discovery",
  T1529: "System Shutdown/Reboot",
  T1531: "Account Access Removal",
  T1539: "Steal Web Session Cookie",
  T1543: "Create or Modify System Process",
  "T1543.003": "Windows Service",
  T1546: "Event Triggered Execution",
  T1547: "Boot or Logon Autostart Execution",
  T1548: "Abuse Elevation Control Mechanism",
  T1550: "Use Alternate Authentication Material",
  T1552: "Unsecured Credentials",
  T1553: "Subvert Trust Controls",
  T1555: "Credentials from Password Stores",
  T1556: "Modify Authentication Process",
  T1557: "Adversary-in-the-Middle",
  T1558: "Steal or Forge Kerberos Tickets",
  T1560: "Archive Collected Data",
  T1562: "Impair Defenses",
  T1563: "Remote Service Session Hijacking",
  T1564: "Hide Artifacts",
  T1565: "Data Manipulation",
  T1566: "Phishing",
  T1567: "Exfiltration Over Web Service",
  T1568: "Dynamic Resolution",
  T1569: "System Services",
  T1570: "Lateral Tool Transfer",
  T1571: "Non-Standard Port",
  T1572: "Protocol Tunneling",
  T1573: "Encrypted Channel",
  T1574: "Hijack Execution Flow",
  T1580: "Cloud Infrastructure Discovery",
  T1590: "Gather Victim Network Information",
  T1595: "Active Scanning",
  T1611: "Escape to Host",
  T1613: "Container and Resource Discovery",
  T1621: "Multi-Factor Authentication Request Generation",
};

/** Sub-techniques (T1059.001) fall back to parent name when not mapped. */
function mitreName(id) {
  return MITRE_NAMES[id] || MITRE_NAMES[String(id).split(".")[0]] || id;
}

function mitreTaggedTotalFromAgg(techniquesAgg) {
  let n = 0;
  for (const b of techniquesAgg?.buckets || []) n += bucketCount(b);
  n += Number(techniquesAgg?.sum_other_doc_count) || 0;
  return n;
}

function mitreTacticTaggedTotalFromAgg(byTacticAgg) {
  let n = 0;
  for (const b of byTacticAgg?.buckets || []) {
    const name = String(b.key || "").trim();
    if (!name || name === "unknown") continue;
    n += bucketCount(b);
  }
  n += Number(byTacticAgg?.sum_other_doc_count) || 0;
  return n;
}

function rollupMitreFromAgg(agg, limit = 8) {
  const rank = { critical: 4, high: 3, medium: 2, low: 1, informational: 0, info: 0 };
  const out = [];
  for (const b of agg?.buckets || []) {
    const id = String(b.key || "").trim();
    if (!id) continue;
    let severity = "medium";
    let best = -1;
    for (const s of b.severity?.buckets || []) {
      const r = rank[String(s.key).toLowerCase()] ?? 0;
      if (r > best) {
        best = r;
        severity = String(s.key).toLowerCase();
      }
    }
    const tactic = b.tactic?.buckets?.[0]?.key || "unknown";
    out.push({
      id,
      name: mitreName(id),
      tactic,
      count: bucketCount(b),
      severity,
    });
  }
  const cap = Number.isFinite(limit) && limit > 0 ? limit : 8;
  return out.sort((a, b) => b.count - a.count).slice(0, cap);
}

/** Tactic bars — per-doc `evidence.mitre_tactic` (matches /api/alerts MITRE drill). */
function rollupMitreByTactic(byTacticAgg) {
  const out = [];
  for (const b of byTacticAgg?.buckets || []) {
    const name = String(b.key || "").trim();
    if (!name || name === "unknown") continue;
    const techniqueIds = (b.techniques?.buckets || [])
      .map((t) => String(t.key || "").trim())
      .filter(Boolean);
    out.push({
      name,
      count: bucketCount(b),
      techniqueCount: techniqueIds.length,
      techniqueIds,
    });
  }
  return out.sort((a, b) => b.count - a.count).slice(0, 12);
}

/** Bar counts = same listable total as MITRE tactic drill (`/api/alerts`). */
async function mitreTacticBarsWithListableCounts(byTacticAgg, timeQuery, range) {
  const rows = rollupMitreByTactic(byTacticAgg);
  if (!rows.length) return rows;
  const enriched = await Promise.all(
    rows.map(async (row) => {
      const mitreClause = buildMitreMustClause(row.name, row.techniqueIds);
      if (!mitreClause) return row;
      const count = await countListableDetections({
        must: [timeQuery, mitreClause],
        range,
        skipActivityFilter: true,
      });
      return { ...row, count };
    })
  );
  return enriched.sort((a, b) => b.count - a.count).slice(0, 12);
}

function rollupMitre(hits) {
  const byId = new Map();
  const rank = { critical: 4, high: 3, medium: 2, low: 1, informational: 0, info: 0 };
  for (const h of hits) {
    const ev = h.evidence || {};
    const id = String(ev.mitre_technique || "").trim() || String(ev.mitre_tactic || "unknown");
    if (!id) continue;
    const prev = byId.get(id) || {
      id,
      name: mitreName(id),
      tactic: ev.mitre_tactic || "unknown",
      count: 0,
      severity: h.severity || "medium",
    };
    prev.count += 1;
    if ((rank[h.severity] || 0) > (rank[prev.severity] || 0)) prev.severity = h.severity;
    if (ev.mitre_tactic) prev.tactic = ev.mitre_tactic;
    byId.set(id, prev);
  }
  return [...byId.values()].sort((a, b) => b.count - a.count).slice(0, 8);
}

function whyFromDetectors(modules, detectors, reason) {
  const mods = (modules || []).filter(Boolean).join(" + ");
  const dets = (detectors || []).slice(0, 3).filter(Boolean).join(", ");
  const bits = [mods, dets, reason].filter(Boolean);
  return bits.join(" — ") || "";
}

function clampPct(n) {
  const v = Number(n);
  if (!Number.isFinite(v) || v <= 0) return 0;
  return Math.round(Math.min(100, v) * 10) / 10;
}

/** Trend Δ% only — counters must not use this. */
function clampChange(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return 0;
  return Math.round(Math.max(-100, Math.min(100, v)) * 10) / 10;
}

function threatLevelFrom(openCritical, openHigh, openIncidents) {
  if (openCritical >= 3) return 4;
  if (openCritical >= 1 || openHigh >= 15) return 3;
  if (openHigh >= 3 || openIncidents >= 10) return 2;
  if (openIncidents >= 1) return 1;
  return 0;
}

async function safe(label, fn, fallback) {
  try {
    return await fn();
  } catch (err) {
    console.error(`[dashboard:${label}]`, err.message);
    return fallback;
  }
}

function kpiIdBaseForModule(moduleIndex) {
  return 1 + MODULES.slice(0, moduleIndex).reduce((s, m) => s + m.kpis.length, 0);
}

function buildDashboardKpis(aggs, onlyModuleId = null) {
  const { detAgg, incidents, baselines, peerGroups, reviewsAgg, riskWin, activeForCards } = aggs;
  const detByModule = termsMap(detAgg.aggregations?.modules);
  const reviewByModule = termsMap(reviewsAgg.aggregations?.modules);
  const incidentByModule = termsMap(incidents.aggregations?.modules);
  const riskByModule = termsMap(riskWin.aggregations?.modules);
  const baselineTypes = termsMap(baselines.aggregations?.types);
  const coreBaselined =
    bucketCount(baselineTypes.user) +
    bucketCount(baselineTypes.host) +
    bucketCount(baselineTypes.application);
  const peersRaw = os.sourceHits(peerGroups);
  const peers = peersRaw
    .map((src) => {
      const members = (Array.isArray(src.members) ? src.members : [])
        .map((m) => String(m || "").trim())
        .filter((m) => m && !isFixtureEntity(m));
      const outlierSet = new Set(
        (Array.isArray(src.outlier_members) ? src.outlier_members : [])
          .map((m) => String(m || "").trim())
          .filter((m) => m && !isFixtureEntity(m))
      );
      const outliers = members.filter((m) => outlierSet.has(m));
      if (!members.length) return null;
      return {
        ...src,
        member_count: members.length,
        outlier_count: outliers.length,
        members,
        outlier_members: outliers,
      };
    })
    .filter(Boolean);

  const modStats = MODULES.map((mod) => {
    const b = detByModule[mod.id];
    const rb = riskByModule[mod.id];
    const dets = bucketCount(b);
    const riskUnique = Number(rb?.unique_signals?.value) || 0;
    const preferRisk = riskUnique > dets;
    const activeDets = Math.max(dets, riskUnique);
    return {
      mod,
      dets,
      preferRisk,
      activeDets,
      entities: preferRisk
        ? Number(rb?.entities?.value) || Number(b?.entities?.value) || 0
        : Number(b?.entities?.value) || Number(rb?.entities?.value) || 0,
      highSev: bucketCount(b?.high_sev),
      highConf: bucketCount(b?.high_conf),
      riskHigh: Number(rb?.high?.unique?.value) || bucketCount(rb?.high),
      riskHighConf: Number(rb?.high_conf?.unique?.value) || bucketCount(rb?.high_conf),
      trend: pickTrend(sparkFromHistogram(b?.timeline), sparkFromHistogram(rb?.timeline)),
    };
  });
  const totalActive = modStats.reduce((s, m) => s + m.activeDets, 0);

  const kpis = [];
  for (let mi = 0; mi < MODULES.length; mi++) {
    const mod = MODULES[mi];
    if (onlyModuleId && mod.id !== onlyModuleId) continue;
    const st = modStats[mi];
    const {
      dets,
      preferRisk,
      activeDets,
      entities,
      highSev,
      highConf,
      riskHigh,
      riskHighConf,
      trend,
    } = st;
    const change = changePercent(trend);
    const incidentsN = bucketCount(incidentByModule[mod.id]);
    const reviewsB = reviewByModule[mod.id];
    const reviewTotal = bucketCount(reviewsB);
    const verdicts = termsMap(reviewsB?.verdicts);
    const tpN = bucketCount(verdicts.tp) + bucketCount(verdicts.true_positive);
    const unreviewed = Math.max(0, activeDets - reviewTotal);

    let rate;
    if (mod.id === "peer_group_analysis") {
      rate = peerOutlierRate(peers);
    } else if (mod.id === "behavior_analysis" && coreBaselined > 0 && entities > 0) {
      rate = Math.round((entities / coreBaselined) * 1000) / 10;
    } else if (totalActive > 0) {
      rate = Math.round((activeDets / totalActive) * 1000) / 10;
    } else if (activeDets > 0) {
      rate = clampPct(activeDets);
    } else {
      rate = 0;
    }

    let highRiskCount;
    if (mod.id === "string_comparators") {
      const fromRisk = preferRisk ? riskHighConf : dets > 0 ? highConf : riskHighConf;
      highRiskCount = Math.max(Number(fromRisk) || 0, Number(highConf) || 0, Number(riskHighConf) || 0);
    } else if (mod.id === "peer_group_analysis") {
      highRiskCount = peerHighRiskCount(peers, riskHigh);
    } else {
      const fromRisk = preferRisk ? riskHigh : dets > 0 ? highSev : riskHigh;
      highRiskCount = Math.max(Number(fromRisk) || 0, Number(highSev) || 0, Number(riskHigh) || 0);
    }

    let conversion;
    if (["string_comparators", "peer_group_analysis", "event_rarity", "algo_generated_domain"].includes(mod.id)) {
      conversion = reviewTotal > 0 ? Math.round((tpN / reviewTotal) * 1000) / 10 : 0;
    } else {
      conversion = activeDets
        ? Math.min(100, Math.round((incidentsN / activeDets) * 1000) / 10)
        : 0;
    }

    const values = {
      rate: clampPct(rate),
      highRisk: Math.max(0, Math.round(Number(highRiskCount) || 0)),
      conversion: clampPct(conversion),
    };
    let kpiId = kpiIdBaseForModule(mi);
    for (const spec of mod.kpis) {
      const isCounter = spec.widget === "counter";
      const value = isCounter ? values[spec.key] || 0 : values[spec.key] || 0;
      const unit = isCounter ? "" : "%";
      const target = isCounter ? spec.target : Math.min(spec.target, 100);
      kpis.push({
        id: kpiId++,
        name: spec.name,
        category: mod.category,
        module: mod.id,
        widget: spec.widget,
        statusColor: mod.statusColor,
        value,
        unit,
        target,
        trend,
        trendDirection: trendDirection(change, spec.widget),
        changePercent: clampChange(change),
        status: kpiStatus(spec.widget, value, target),
        unreviewed,
        detectionCount: activeDets,
        kpiKey: spec.key,
      });
    }
  }
  return { kpis };
}

async function loadKpiContext(range) {
  const gte = rangeToGte(range);
  const lte = rangeToLte(range);
  const interval = intervalForRange(range);
  const hist = (field = "@timestamp") => dateHist(interval, gte, undefined, field, lte);
  const timeQuery = detectionWindowRange(gte, lte);
  const incidentWindowQuery = incidentInWindowQuery(gte, lte);
  const emptySearch = { hits: { total: 0, hits: [] }, aggregations: {} };

  const [detAgg, incidents, baselines, peerGroups, reviewsAgg, riskWin] = await Promise.all([
    os.search(os.INDICES.detections, {
      size: 0,
      query: reviewableDetectionsQuery(timeQuery),
      aggs: {
        modules: {
          terms: { field: df("module"), size: 20 },
          aggs: {
            entities: { cardinality: { field: df("entity_value") } },
            high_sev: { filter: terms(df, "severity", ["high", "critical"]) },
            high_conf: { filter: { range: { confidence_score: { gte: 80 } } } },
            timeline: hist(),
          },
        },
      },
    }),
    os.search(os.INDICES.incidents, {
      size: 0,
      query: liveIncidentBoardQuery(incidentWindowQuery),
      aggs: {
        modules: { terms: { field: inf("modules"), size: 20 } },
      },
    }),
    os.search(os.INDICES.baselines, {
      size: 0,
      aggs: {
        types: { terms: { field: "entity_type", size: 30 } },
      },
    }),
    os.search(os.INDICES.peerGroups, {
      size: 50,
      query: { range: { outlier_count: { gt: 0 } } },
      sort: [{ peer_group_risk_score: "desc" }],
      _source: [
        "group_label",
        "group_type",
        "member_count",
        "outlier_count",
        "outlier_members",
        "members",
        "peer_group_risk_score",
        "peer_group_risk_level",
      ],
    }),
    safe("reviews", () =>
      os.search(os.INDICES.reviews, {
        size: 0,
        query: timeQuery,
        aggs: {
          modules: {
            terms: { field: "module", size: 20 },
            aggs: {
              verdicts: { terms: { field: "verdict", size: 10 } },
            },
          },
        },
      }),
      emptySearch
    ),
    safe(
      "risk",
      () =>
        os.search(os.INDICES.risk, {
          size: 0,
          query: timeQuery,
          aggs: {
            modules: {
              terms: { field: "module", size: 20 },
              aggs: {
                high: {
                  filter: { terms: { risk_level: ["high", "critical"] } },
                  aggs: {
                    unique: { cardinality: { field: "source_detection_id", precision_threshold: 400 } },
                  },
                },
                high_conf: {
                  filter: { range: { confidence_score: { gte: 80 } } },
                  aggs: {
                    unique: { cardinality: { field: "source_detection_id", precision_threshold: 400 } },
                  },
                },
                unique_signals: { cardinality: { field: "source_detection_id", precision_threshold: 400 } },
                entities: { cardinality: { field: "entity_value", precision_threshold: 400 } },
                timeline: hist(),
              },
            },
          },
        }),
      emptySearch
    ),
  ]);

  const activeForCards = await loadActiveEntitySets(range);
  return {
    ...rangeFields(range),
    generatedAt: new Date().toISOString(),
    detAgg,
    incidents,
    baselines,
    peerGroups,
    reviewsAgg,
    riskWin,
    activeForCards,
  };
}

async function getDashboardKpisList(range) {
  const ctx = await loadKpiContext(range);
  const { kpis } = buildDashboardKpis(ctx);
  return { ...rangeFields(range), generatedAt: ctx.generatedAt, kpis };
}

async function getDashboardModuleKpis(range, moduleId) {
  if (!MODULE_BY_ID[moduleId]) {
    const err = new Error(`Unknown KPI module: ${moduleId}`);
    err.status = 400;
    throw err;
  }
  const ctx = await loadKpiContext(range);
  const { kpis } = buildDashboardKpis(ctx, moduleId);
  return { ...rangeFields(range), generatedAt: ctx.generatedAt, module: moduleId, kpis };
}

async function getDashboard(range = "24h", part = "full") {
  const gte = rangeToGte(range);
  const lte = rangeToLte(range);
  const interval = intervalForRange(range);
  const hist = (field = "@timestamp") => dateHist(interval, gte, undefined, field, lte);
  const timeQuery = detectionWindowRange(gte, lte);
  const lastSeenQuery = { range: { last_seen: { gte, lte } } };
  const incidentWindowQuery = incidentInWindowQuery(gte, lte);
  const emptySearch = { hits: { total: 0, hits: [] }, aggregations: {} };
  const emptyCount = { count: 0 };
  const needSummary = part === "full" || part === "summary";
  const needKpi = part === "full";
  const needPanel = part === "full" || part === "panels";
  const fetch = (enabled, factory, empty = emptySearch) => (enabled ? factory() : Promise.resolve(empty));
  const fetchCount = (enabled, factory) => (enabled ? factory() : Promise.resolve(emptyCount));

  const [
    detAgg,
    entityRisk,
    topUsers,
    topHosts,
    topIps,
    incidents,
    incidentTrend,
    baselines,
    peerGroups,
    detectionsMinute,
    hostsCard,
    reviewsAgg,
    heatmap,
    timeline,
    lastDetection,
    mitre,
    riskWin,
    highIncTrend,
    topIncidents,
  ] = await Promise.all([
    fetch(needSummary || needKpi || needPanel, () =>
      os.search(os.INDICES.detections, {
      size: 0,
      query: reviewableDetectionsQuery(timeQuery),
      aggs: {
        timeline: hist(),
        severity_breakdown: { terms: { field: df("severity"), size: 10 } },
        high_conf: { filter: { range: { confidence_score: { gte: 50 } } } },
        critical_sev: {
          filter: openCriticalDetectionFilter(),
          aggs: { timeline: hist() },
        },
        modules: {
          terms: { field: df("module"), size: 20 },
          aggs: {
            entities: { cardinality: { field: df("entity_value") } },
            high_sev: { filter: terms(df, "severity", ["high", "critical"]) },
            high_conf: { filter: { range: { confidence_score: { gte: 80 } } } },
            timeline: hist(),
          },
        },
      },
    })),
    fetch(needSummary || needKpi || needPanel, () =>
      os.search(os.INDICES.entityRisk, {
      size: 0,
      query: lastSeenQuery,
      aggs: {
        levels: { terms: { field: ef("risk_level"), size: 10 } },
        high: { filter: terms(ef, "risk_level", ["high", "critical"]) },
        risky_users: {
          filter: {
            bool: {
              must: [term(ef, "entity_type", "user"), riskyEntityScoreFilter()],
              must_not: fixtureMustNot(),
            },
          },
        },
        risky_hosts: {
          filter: {
            bool: {
              must: [term(ef, "entity_type", "host"), riskyEntityScoreFilter()],
              must_not: fixtureMustNot(),
            },
          },
        },
        risky_ips: {
          filter: {
            bool: {
              must: [
                terms(ef, "entity_type", ["source_ip", "destination_ip", "ip", "host_ip"]),
                riskyEntityScoreFilter(),
              ],
              must_not: fixtureMustNot(),
            },
          },
        },
        by_module: {
          terms: { field: ef("modules"), size: 20 },
          aggs: {
            high: { filter: terms(ef, "risk_level", ["high", "critical"]) },
          },
        },
      },
    })),
    fetch(needPanel, () =>
      os.search(os.INDICES.entityRisk, {
      size: 40,
      query: {
        bool: {
          must: [term(ef, "entity_type", "user"), lastSeenQuery, riskyEntityScoreFilter()],
          must_not: fixtureMustNot(),
        },
      },
      sort: [{ risk_score: "desc" }],
      _source: [
        "entity_value",
        "risk_score",
        "risk_level",
        "detection_count",
        "detector_count",
        "modules",
        "detectors_triggered",
        "entity_class",
        "explanation",
        "first_seen",
        "last_seen",
      ],
    })),
    fetch(needPanel, () =>
      os.search(os.INDICES.entityRisk, {
      size: 40,
      query: {
        bool: {
          must: [term(ef, "entity_type", "host"), lastSeenQuery, riskyEntityScoreFilter()],
          must_not: fixtureMustNot(),
        },
      },
      sort: [{ risk_score: "desc" }],
      _source: HOST_RISK_SOURCE,
    })),
    fetch(needPanel, () =>
      os.search(os.INDICES.entityRisk, {
      size: 40,
      query: {
        bool: {
          must: [
            terms(ef, "entity_type", ["source_ip", "destination_ip", "ip", "host_ip"]),
            lastSeenQuery,
            riskyEntityScoreFilter(),
          ],
          must_not: fixtureMustNot(),
        },
      },
      sort: [{ risk_score: "desc" }],
      _source: [
        "entity_value",
        "entity_type",
        ...HOST_RISK_SOURCE.filter((f) => f !== "entity_value"),
      ],
    })),
    fetch(needSummary || needKpi || needPanel, () =>
      os.search(os.INDICES.incidents, {
      size: 0,
      query: liveIncidentBoardQuery(incidentWindowQuery),
      aggs: {
        severity: { terms: { field: inf("severity"), size: 10 } },
        modules: { terms: { field: inf("modules"), size: 20 } },
        open: { filter: openIncidentFilter() },
        closed: { filter: closedIncidentFilter() },
        open_critical: { filter: openCriticalIncidentFilter() },
        open_high: { filter: openHighIncidentFilter() },
        open_medium: {
          filter: {
            bool: {
              must: [term(inf, "severity", "medium"), openIncidentFilter()],
            },
          },
        },
        entity_types: { terms: { field: inf("entity_type"), size: 10 } },
      },
    })),
    fetch(needPanel, () =>
      os.search(os.INDICES.incidents, {
      size: 0,
      query: liveIncidentBoardQuery({ range: { first_seen: { gte: "now-30d", lte: "now" } } }),
      aggs: {
        daily: dateHist(null, "now-30d", "1d", "first_seen"),
      },
    })),
    fetch(needSummary || needKpi, () =>
      os.search(os.INDICES.baselines, {
      size: 0,
      aggs: {
        types: { terms: { field: "entity_type", size: 30 } },
      },
    })),
    fetch(needKpi, () =>
      os.search(os.INDICES.peerGroups, {
      size: 50,
      query: { range: { outlier_count: { gt: 0 } } },
      sort: [{ peer_group_risk_score: "desc" }],
      _source: [
        "group_label",
        "group_type",
        "member_count",
        "outlier_count",
        "outlier_members",
        "members",
        "peer_group_risk_score",
        "peer_group_risk_level",
      ],
    })),
    fetchCount(needSummary, async () => ({ count: await os.alertsPerSecond() })),
    fetch(needSummary, () =>
      os.search(os.INDICES.detections, {
        size: 0,
        query: { bool: { must: [timeQuery, term(df, "entity_type", "host")] } },
        aggs: { hosts: { cardinality: { field: df("entity_value") } } },
      })
    ),
    fetch(needKpi, () =>
      safe(
      "reviews",
      () =>
        os.search(os.INDICES.reviews, {
          size: 0,
          query: timeQuery,
          aggs: {
            modules: {
              terms: { field: "module", size: 20 },
              aggs: {
                verdicts: { terms: { field: "verdict", size: 10 } },
              },
            },
          },
        }),
      emptySearch
    )),
    fetch(needPanel, () =>
      os.search(os.INDICES.detections, {
      size: 0,
      query: {
        bool: {
          must: [timeQuery],
          must_not: reviewableDetectionMustNot(),
        },
      },
      aggs: {
        hours: {
          date_histogram: {
            field: "@timestamp",
            calendar_interval: "1h",
            min_doc_count: 0,
          },
        },
      },
    })),
    fetch(needPanel, () =>
      os.search(os.INDICES.incidents, {
      size: 20,
      query: liveIncidentBoardQuery(incidentWindowQuery, unreviewedIncidentFilter()),
      sort: [{ incident_score: "desc" }, { first_seen: "desc" }],
      _source: [
        "incident_id",
        "first_seen",
        "last_seen",
        "entity_value",
        "entity_type",
        "severity",
        "incident_score",
        "correlation_score",
        "title",
        "modules",
        "detectors",
        "status",
        "analyst_action",
      ],
    })),
    fetch(needSummary, () =>
      os.search(os.INDICES.detections, {
        size: 1,
        sort: [{ "@timestamp": "desc" }],
        _source: ["@timestamp", "entity_value", "entity_type"],
      })
    ),
    fetch(needPanel, () =>
      safe(
      "mitre",
      () =>
        os.search(os.INDICES.detections, {
          size: 0,
          query: {
            bool: {
              must: [timeQuery, { exists: { field: "evidence.mitre_technique" } }],
              must_not: reviewableDetectionMustNot(),
            },
          },
          aggs: {
            techniques: {
              terms: { field: "evidence.mitre_technique.keyword", size: 50 },
              aggs: {
                severity: { terms: { field: df("severity"), size: 5 } },
                tactic: { terms: { field: "evidence.mitre_tactic.keyword", size: 1 } },
              },
            },
            by_tactic: {
              terms: { field: "evidence.mitre_tactic.keyword", size: 30 },
              aggs: {
                techniques: { terms: { field: "evidence.mitre_technique.keyword", size: 100 } },
              },
            },
          },
        }),
      emptySearch
    )),
    fetch(needKpi || needPanel, () =>
      safe(
      "risk",
      () =>
        os.search(os.INDICES.risk, {
          size: 0,
          query: timeQuery,
          aggs: {
            modules: {
              terms: { field: "module", size: 20 },
              aggs: {
                // Unique signals — raw risk docs inflate high-risk KPI cards (e.g. 114 docs → 5 signals).
                high: {
                  filter: { terms: { risk_level: ["high", "critical"] } },
                  aggs: {
                    unique: { cardinality: { field: "source_detection_id", precision_threshold: 400 } },
                  },
                },
                high_conf: {
                  filter: { range: { confidence_score: { gte: 80 } } },
                  aggs: {
                    unique: { cardinality: { field: "source_detection_id", precision_threshold: 400 } },
                  },
                },
                unique_signals: { cardinality: { field: "source_detection_id", precision_threshold: 400 } },
                entities: { cardinality: { field: "entity_value", precision_threshold: 400 } },
                timeline: hist(),
              },
            },
            critical: {
              filter: { term: { risk_level: "critical" } },
              aggs: { timeline: hist() },
            },
          },
        }),
      emptySearch
    )),
    fetch(needPanel, () =>
      os.search(os.INDICES.incidents, {
      size: 0,
      query: liveIncidentBoardQuery(incidentWindowQuery),
      aggs: {
        timeline: {
          ...hist("first_seen"),
          aggs: {
            high: { filter: term(inf, "severity", "high") },
            medium: { filter: term(inf, "severity", "medium") },
            critical: { filter: term(inf, "severity", "critical") },
          },
        },
      },
    })),
    fetch(needPanel, () =>
      safe(
      "topIncidents",
      () =>
        os.search(os.INDICES.incidents, {
          size: 40,
          query: liveIncidentBoardQuery(incidentWindowQuery, unreviewedIncidentFilter()),
          sort: [{ incident_score: "desc" }, { first_seen: "desc" }],
          _source: [
            "incident_id",
            "entity_value",
            "entity_type",
            "severity",
            "incident_score",
            "correlation_score",
            "title",
            "modules",
            "detectors",
            "status",
            "analyst_action",
            "first_seen",
          ],
        }),
      emptySearch
    )),
  ]);

  const generatedAt = new Date().toISOString();
  const openIncidents = bucketCount(incidents.aggregations?.open);
  const closedIncidents = bucketCount(incidents.aggregations?.closed);
  const incidentsInWindow = os.hitsTotal(incidents);
  const openCritical = bucketCount(incidents.aggregations?.open_critical);
  const openHigh = bucketCount(incidents.aggregations?.open_high);
  const openMedium = bucketCount(incidents.aggregations?.open_medium);

  if (part === "summary") {
    const baselineTypes = termsMap(baselines.aggregations?.types);
    const totalAlerts =
      os.hitsTotal(detAgg) || (await countDetectionsInWindow(range));
    const highConfidenceAlerts = bucketCount(detAgg.aggregations?.high_conf);
    const criticalAlerts = openCritical;
    const alertsTrendPercent = clampChange(changePercent(sparkFromHistogram(detAgg.aggregations?.timeline)));
    const criticalAlertsTrendPercent = clampChange(
      changePercent(sparkFromHistogram(detAgg.aggregations?.critical_sev?.timeline))
    );
    const monitoredEntities =
      os.hitsTotal(entityRisk) ||
      Object.values(baselineTypes).reduce((s, b) => s + bucketCount(b), 0);
    const eps = Number(detectionsMinute.count) || 0;
    const sensors = Number(hostsCard.aggregations?.hosts?.value) || 0;
    const lastHit = lastDetection?.hits?.hits?.[0]?._source;
    const lastTs = lastHit?.["@timestamp"];
    const ageSec = lastTs ? Math.max(0, (Date.now() - Date.parse(lastTs)) / 1000) : null;
    let systemHealth = 0;
    if (ageSec != null && Number.isFinite(ageSec)) {
      if (ageSec <= 30) systemHealth = 100;
      else if (ageSec >= 900) systemHealth = 0;
      else systemHealth = Math.round(100 * (1 - (ageSec - 30) / 870));
    }
    return {
      ...rangeFields(range),
      generatedAt,
      header: {
        threatLevel: threatLevelFrom(openCritical, openHigh, openIncidents),
        threatLabels: ["Low", "Guarded", "Elevated", "High", "Severe"],
        activeIncidents: openIncidents,
        closedIncidents,
        incidentsInWindow,
        openHighIncidents: openHigh,
        openMediumIncidents: openMedium,
        openCriticalIncidents: openCritical,
        criticalAlerts,
        alertsTrendPercent,
        criticalAlertsTrendPercent,
        openAlerts: totalAlerts,
        totalAlerts,
        highConfidenceAlerts,
        highConfidenceRate:
          totalAlerts > 0
            ? Math.round((highConfidenceAlerts / totalAlerts) * 1000) / 10
            : 0,
        monitoredEntities,
        systemHealth,
        ingestLagSec: ageSec == null ? null : Math.round(ageSec),
        eps,
        sensors,
        lastSync: lastTs || null,
      },
    };
  }

  let timelineHits = timeline;
  let topIncidentHits = topIncidents;
  if (needPanel && (os.hitsTotal(timeline) === 0 || os.hitsTotal(topIncidents) === 0)) {
    // When nothing is open, show recent closed — but skip engine-marked volume/productivity
    // noise so the board does not look like those FPs are still the story.
    // Sort on last_seen/first_seen — older indices may lack closed_at (sort on missing field → OS 400).
    const closedRecent = await safe(
      "closedRecentIncidents",
      () =>
        os.search(os.INDICES.incidents, {
          size: 20,
          query: liveIncidentBoardQuery(incidentWindowQuery, {
            bool: {
              must: [closedIncidentFilter()],
              must_not: [
                {
                  terms: {
                    [inf("close_reason")]: ["analyst_expected", "common_productivity_fp"],
                  },
                },
              ],
            },
          }),
          sort: [{ last_seen: "desc" }, { first_seen: "desc" }, { incident_score: "desc" }],
          _source: [
            "incident_id",
            "first_seen",
            "last_seen",
            "closed_at",
            "entity_value",
            "entity_type",
            "severity",
            "incident_score",
            "correlation_score",
            "title",
            "modules",
            "detectors",
            "status",
            "analyst_action",
            "close_reason",
            "analyst_verdict",
          ],
        }),
      emptySearch
    );
    if (os.hitsTotal(timeline) === 0) timelineHits = closedRecent;
    if (os.hitsTotal(topIncidents) === 0) topIncidentHits = closedRecent;
  }

  let kpis = [];
  let featureCount = 0;
  const activeForCards =
    needKpi || needPanel ? await loadActiveEntitySets(range) : null;
  if (needKpi) {
    featureCount = os.hitsTotal(detAgg);
    const built = buildDashboardKpis(
      {
        detAgg,
        incidents,
        baselines,
        peerGroups,
        reviewsAgg,
        riskWin,
        activeForCards,
      }
    );
    kpis = built.kpis;
  }

  if (!needKpi) {
    featureCount = os.hitsTotal(detAgg);
  }

  const highRiskEntities = bucketCount(entityRisk.aggregations?.high);
  const incByType = {};
  for (const b of incidents.aggregations?.entity_types?.buckets || []) incByType[b.key] = bucketCount(b);
  const mapIncident = (i) => {
    const row = mapSourceToIncidentShape(i);
    return {
      id: row.incident_id || row.id,
      entity: row.entity_value,
      entityType: row.entity_type,
      severity: row.severity,
      score: incidentScore(row.calculated_score ?? row.incident_score ?? row.score),
      title: row.title || "",
      status: row.status || "",
      modules: row.modules || [],
      kind: whyFromDetectors(row.modules, row.detectors || [], ""),
    };
  };
  const allIncidents = os
    .sourceHits(topIncidentHits)
    .map(mapIncident)
    .filter((i) => i.entity && !isJunkEntity(i.entity) && !isFixtureEntity(i.entity));
  const userIncidentsList = allIncidents.filter((i) => incidentBucket(i) === "user");
  const userIncByEntity = {};
  for (const inc of userIncidentsList) {
    if (inc.entity && !userIncByEntity[inc.entity]) userIncByEntity[inc.entity] = inc;
  }
  const ipIncidentsList = allIncidents.filter((i) => incidentBucket(i) === "ip");
  const hostIncidentsList = allIncidents.filter((i) => incidentBucket(i) === "host");
  const processIncidentsList = allIncidents.filter((i) => incidentBucket(i) === "process");

  const topUsersEr = needPanel ? os.sourceHits(topUsers) : [];
  const { allUserHits } = needPanel
    ? await loadRiskyUserHits(timeQuery, topUsersEr)
    : { allUserHits: [] };
  const riskyUserCount = bucketCount(entityRisk.aggregations?.risky_users);
  const riskyHostCount = bucketCount(entityRisk.aggregations?.risky_hosts);
  const riskyIpCount = bucketCount(entityRisk.aggregations?.risky_ips);
  let userHits = allUserHits
    .filter((u) => !activeForCards || hasFeatureActivity(u.entity_value, "user", activeForCards))
    .slice(0, 10);
  let hostHits = filterHostRiskHits(os.sourceHits(topHosts));
  const onlyIps = hostHits.length > 0 && hostHits.every((h) => isIpLike(h.entity_value));
  if (hostHits.length === 0 || onlyIps) {
    const fromFeatures = await fallbackActiveHosts(timeQuery);
    const seen = new Set(hostHits.map((h) => h.entity_value));
    for (const h of fromFeatures) {
      if (!seen.has(h.entity_value) && (Number(h.risk_score) || 0) > 0) {
        hostHits.push(h);
        seen.add(h.entity_value);
      }
    }
    hostHits = hostHits
      .filter((h) => (Number(h.risk_score) || 0) > 0)
      .sort((a, b) => (Number(b.risk_score) || 0) - (Number(a.risk_score) || 0))
      .slice(0, 10);
  }
  const ipByAddr = new Map();
  for (const row of os.sourceHits(topIps)) {
    const ip = String(row.entity_value || "").trim();
    if (!ip || !isIpLike(ip) || isJunkEntity(ip) || isFixtureEntity(ip)) continue;
    if (activeForCards && !hasFeatureActivity(ip, "source_ip", activeForCards)) continue;
    const score = Number(row.risk_score) || 0;
    const prev = ipByAddr.get(ip);
    if (!prev || score > (Number(prev.risk_score) || 0)) ipByAddr.set(ip, row);
  }
  if (ipByAddr.size < 10) {
    const ipWindow = await ipDetectionWindowRank(timeQuery, 40);
    for (const win of ipWindow.rows) {
      const ip = win.entity_value;
      const score = Number(win.window_score) || 0;
      const prev = ipByAddr.get(ip);
      if (!prev || score > (Number(prev.risk_score) || 0)) {
        ipByAddr.set(ip, {
          entity_value: ip,
          entity_type: win.entity_type || "source_ip",
          risk_score: score,
          detection_count: win.detection_count,
          detectors_triggered: win.detectors_triggered,
          modules: win.modules,
        });
      }
    }
  }
  let ipHits = [...ipByAddr.values()]
    .sort((a, b) => (Number(b.risk_score) || 0) - (Number(a.risk_score) || 0))
    .slice(0, 10);
  if (ipHits.length === 0 && activeForCards) {
    ipHits = await fallbackActiveIps(timeQuery, activeForCards);
  }
  const userNames = userHits.map((u) => u.entity_value).filter(Boolean);
  const hostNames = hostHits.map((h) => h.entity_value).filter(Boolean);
  const hostSignalMap = hostNames.length ? await hostDetectionSummary(timeQuery, hostNames) : new Map();
  // Rank/display score = entity-risk, but only keep hosts with live detections in-window.
  hostHits = hostHits
    .map((h) => {
      const sig = hostSignalMap.get(h.entity_value);
      if (!sig?.signals?.length) return null;
      const erScore = Math.round((Number(h.risk_score) || 0) * 10) / 10;
      return {
        ...h,
        risk_score: erScore,
        risk_level: displayRiskLevel(erScore, h.risk_level || sig.level),
        detection_count: Math.max(Number(h.detection_count) || 0, sig.signals.length),
        detectors_triggered: sig.signals,
        _erScore: erScore,
        _signals: sig.signals,
      };
    })
    .filter(Boolean)
    .sort((a, b) => (b._erScore || 0) - (a._erScore || 0))
    .slice(0, 10);
  const ipNames = ipHits.map((i) => i.entity_value).filter(Boolean);
  const ipSignalMap = ipNames.length ? await ipDetectionSummary(timeQuery, ipNames) : new Map();
  // Same stale-risk guard as users/hosts.
  const liveIpHits = ipHits
    .map((row) => {
      const live = ipSignalMap.get(row.entity_value);
      if (!live?.signals?.length) return null;
      const score = preferEntityRiskScore(row.risk_score, live.score);
      return {
        ...row,
        risk_score: score,
        risk_level: displayRiskLevel(score, row.risk_level || live.level),
        detection_count: Math.max(Number(row.detection_count) || 0, live.signals.length),
        detectors_triggered: live.signals,
      };
    })
    .filter(Boolean)
    .sort((a, b) => (Number(b.risk_score) || 0) - (Number(a.risk_score) || 0))
    .slice(0, 10);
  ipHits.length = 0;
  ipHits.push(...liveIpHits);
  const [userWhy, hostMeta, userIncidents, hostIncidents, ipIncidents] = await Promise.all([
    userNames.length
      ? safe(
          "userWhy",
          () =>
            os.search(os.INDICES.detections, {
              size: 0,
              query: { bool: { must: [timeQuery, terms(df, "entity_value", userNames)] } },
              aggs: {
                users: {
                  terms: { field: df("entity_value"), size: userNames.length },
                  aggs: {
                    top: {
                      top_hits: {
                        size: 1,
                        sort: [{ score: "desc" }],
                        _source: ["reason", "detector_name", "module"],
                      },
                    },
                  },
                },
              },
            }),
          emptySearch
        )
      : emptySearch,
    hostNames.length
      ? safe(
          "hostIp",
          () =>
            os.search(os.INDICES.detections, {
              size: 0,
              query: {
                bool: {
                  must: [timeQuery, terms(df, "entity_value", hostNames)],
                  must_not: fixtureMustNot(),
                },
              },
              aggs: {
                hosts: {
                  terms: { field: df("entity_value"), size: hostNames.length },
                  aggs: {
                    sample: {
                      top_hits: {
                        size: 1,
                        sort: [{ "@timestamp": "desc" }],
                        _source: ["evidence", "host"],
                      },
                    },
                  },
                },
              },
            }),
          emptySearch
        )
      : emptySearch,
    userNames.length
      ? safe(
          "userIncidents",
          () =>
            os.search(os.INDICES.incidents, {
              size: 20,
              query: liveIncidentBoardQuery(
                timeQuery,
                term(inf, "entity_type", "user"),
                terms(inf, "entity_value", userNames)
              ),
              sort: [{ incident_score: "desc" }, { first_seen: "desc" }],
              _source: ["incident_id", "entity_value", "title", "severity", "incident_score", "modules", "status", "analyst_action", "close_reason"],
            }),
          emptySearch
        )
      : emptySearch,
    hostNames.length
      ? safe(
          "hostIncidents",
          () =>
            os.search(os.INDICES.incidents, {
              size: 20,
              query: liveIncidentBoardQuery(timeQuery, terms(inf, "entity_value", hostNames)),
              sort: [{ incident_score: "desc" }, { first_seen: "desc" }],
              _source: ["incident_id", "entity_value", "title", "severity", "incident_score", "modules", "status", "analyst_action", "close_reason"],
            }),
          emptySearch
        )
      : emptySearch,
    ipNames.length
      ? safe(
          "ipIncidents",
          () =>
            os.search(os.INDICES.incidents, {
              size: 20,
              query: liveIncidentBoardQuery(timeQuery, terms(inf, "entity_value", ipNames)),
              sort: [{ incident_score: "desc" }, { first_seen: "desc" }],
              _source: ["incident_id", "entity_value", "title", "severity", "incident_score", "modules", "status", "analyst_action", "close_reason"],
            }),
          emptySearch
        )
      : emptySearch,
  ]);
  const deptMap = {};
  const reasonMap = {};
  for (const b of userWhy?.aggregations?.users?.buckets || []) {
    const hit = b.top?.hits?.hits?.[0]?._source;
    if (hit) reasonMap[b.key] = explainHowFired(hit).lines[0] || hit.reason;
  }
  const ipMap = {};
  for (const b of hostMeta?.aggregations?.hosts?.buckets || []) {
    const src = b.sample?.hits?.hits?.[0]?._source;
    const ev = src?.evidence || {};
    const ip = ev.host_ip || ev.source_ip || src?.host?.ip || "";
    if (ip) ipMap[b.key] = String(ip);
  }
  for (const h of hostHits) {
    if (h._host_ip && !ipMap[h.entity_value]) ipMap[h.entity_value] = h._host_ip;
  }
  const userIncMap = {};
  for (const inc of os.sourceHits(userIncidents)) {
    if (inc.entity_value && !userIncMap[inc.entity_value]) userIncMap[inc.entity_value] = inc;
  }
  const hostIncMap = {};
  for (const inc of os.sourceHits(hostIncidents)) {
    if (inc.entity_value && !hostIncMap[inc.entity_value]) hostIncMap[inc.entity_value] = inc;
  }
  const ipIncMap = {};
  for (const inc of os.sourceHits(ipIncidents)) {
    if (inc.entity_value && !ipIncMap[inc.entity_value]) ipIncMap[inc.entity_value] = inc;
  }

  const incidentDaily = (incidentTrend.aggregations?.daily?.buckets || []).map((b) => ({
    date: b.key_as_string || b.key,
    count: bucketCount(b),
  }));

  const heatBuckets = heatmap.aggregations?.hours?.buckets || [];
  const heat = Array.from({ length: 7 }, () => Array(24).fill(0));
  const istDayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const istFmt = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    hour: "2-digit",
    hourCycle: "h23",
    hour12: false,
  });
  for (const b of heatBuckets) {
    const parts = Object.fromEntries(
      istFmt
        .formatToParts(new Date(b.key))
        .filter((p) => p.type !== "literal")
        .map((p) => [p.type, p.value])
    );
    const day = istDayMap[parts.weekday];
    let hour = Number(parts.hour);
    if (hour === 24) hour = 0;
    if (day == null || !Number.isFinite(hour) || hour < 0 || hour > 23) continue;
    heat[day][hour] += bucketCount(b);
  }

  const severityBreakdown = severityCountsFromTerms(detAgg.aggregations?.severity_breakdown);
  const highRiskRarePanel = needPanel
    ? await loadHighRiskRareEvents(timeQuery, 12)
    : { total: 0, items: [] };
  const unusualUserPanel = needPanel
    ? await loadUnusualUserActivities(timeQuery, 50)
    : { total: 0, items: [] };
  const bruteForcePanel = needPanel ? await loadBruteForcePanel(timeQuery, 8) : { total: 0, items: [] };
  const privilegePanel = needPanel
    ? await loadPrivilegeEscalationPanel(timeQuery, 8)
    : { total: 0, items: [] };
  const mitreByTactic = rollupMitreByTactic(mitre.aggregations?.by_tactic);

  // KPI card + drill SSOT: same entity-risk queries as /risky-users|hosts|ips roster APIs.
  let kpiUserRoster = topUsersEr.slice(0, 50).map(rosterRowFromEntityRiskUser);
  let kpiTopHosts = hostHits
    .map((h) => {
      const inc = hostIncMap[h.entity_value];
      const signals = h._signals?.length ? h._signals : (h.detectors_triggered || []).slice(0, 5);
      const score = Math.round((Number(h._erScore ?? h.risk_score) || 0) * 10) / 10;
      const level = displayRiskLevel(score, h.risk_level);
      return {
        hostname: h.entity_value,
        ip: ipMap[h.entity_value] || h._host_ip || "",
        threats: Number(h.detection_count) || 0,
        detMax: null,
        entityRisk: score,
        level,
        signals,
        why: signals.length ? signals.join(", ") : whyFromDetectors(h.modules, h.detectors_triggered, h.entity_class),
        incident: inc ? `${inc.severity || ""} ${inc.title || ""}`.trim() : "",
        category: h.entity_class || "",
        score,
        modules: h.modules || [],
      };
    })
    .filter((h) => h.score > 0)
    .slice(0, 10);
  let kpiTopIps = ipHits.map((row) => kpiPanelIpFromEr(row));

  if (needPanel) {
    const [erUsers, erHosts, erIps] = await Promise.all([
      getRiskyUsersRoster(range, { page: 1, limit: 50 }),
      getRiskyHostsRoster(range, { page: 1, limit: 10 }),
      getRiskyIpsRoster(range, { page: 1, limit: 10 }),
    ]);
    kpiUserRoster = erUsers.users.map(rosterRowFromEntityRiskUser);
    kpiTopHosts = erHosts.hosts.map((h) => ({
      hostname: h.name,
      ip: "",
      score: h.score,
      level: h.level,
      signals: [],
      why: h.reason || "Elevated host risk",
      threats: h.detections || 0,
      modules: h.modules || [],
    }));
    kpiTopIps = erIps.ips.map((row) => ({
      ip: row.name,
      score: row.score,
      level: row.level,
      threats: 0,
      why: row.reason || "Elevated IP risk",
      modules: [],
    }));
  }

  const panels = {
      severityBreakdown,
      highRiskRareEvents: highRiskRarePanel.items,
      highRiskRareEventTotal: highRiskRarePanel.total,
      unusualUserActivities: unusualUserPanel.items,
      unusualUserActivityTotal: unusualUserPanel.total,
      bruteForceCount: bruteForcePanel.total,
      bruteForceDetections: bruteForcePanel.items,
      privilegeEscalationCount: privilegePanel.total,
      privilegeEscalationDetections: privilegePanel.items,
      threatTrend: {
        critical: sparkFromHistogram(riskWin.aggregations?.critical?.timeline),
        incidents: (highIncTrend.aggregations?.timeline?.buckets || []).map((b) => bucketCount(b)),
        incidentChart: (highIncTrend.aggregations?.timeline?.buckets || []).map((b) => ({
          t: b.key,
          high: bucketCount(b.high),
          medium: bucketCount(b.medium),
          critical: bucketCount(b.critical),
          total: bucketCount(b),
        })),
        events: sparkFromHistogram(detAgg.aggregations?.timeline),
        eventsChart: (detAgg.aggregations?.timeline?.buckets || []).map((b) => ({
          t: b.key,
          count: bucketCount(b),
        })),
        totalEvents: featureCount,
        criticalAlerts: bucketCount(riskWin.aggregations?.critical),
        criticalIncidents: openCritical,
        highIncidents: openHigh,
        mediumIncidents: openMedium,
        byType: {
          user: userIncidentsList.length,
          source_ip: ipIncidentsList.length,
          host: hostIncidentsList.length,
          process: processIncidentsList.length,
        },
        userIncidents: userIncidentsList,
        ipIncidents: ipIncidentsList.slice(0, 40),
        hostIncidents: hostIncidentsList,
        processIncidents: processIncidentsList,
        topIncidents: allIncidents.slice(0, 5),
      },
      riskyUserCount,
      riskyHostCount,
      riskyIpCount,
      riskyUserRoster: kpiUserRoster,
      topRiskyUsers: kpiUserRoster.slice(0, 10).map((u) => {
        const inc = userIncMap[u.name];
        const incScore = inc ? incidentScore(inc.calculated_score ?? inc.incident_score) : null;
        const score = Number(u.score) || 0;
        return {
          name: u.name,
          score,
          level: String(u.level || displayRiskLevel(score, null)).toLowerCase(),
          department: deptMap[u.name] || "",
          anomalies: Number(u.detections) || 0,
          why: whyFromDetectors(u.modules, [], reasonMap[u.name] || ""),
          incident: inc ? `${inc.severity || ""} ${incScore ?? ""}`.trim() : "",
          trend: null,
          modules: u.modules || [],
        };
      }),
      topHosts: kpiTopHosts,
      topRiskyIps: kpiTopIps,
      mitre: rollupMitreFromAgg(mitre.aggregations?.techniques, 8),
      mitreTechniquesAll: rollupMitreFromAgg(mitre.aggregations?.techniques, 50),
      mitreTaggedTotal: mitreTaggedTotalFromAgg(mitre.aggregations?.techniques),
      mitreTacticTaggedTotal: mitreTacticTaggedTotalFromAgg(mitre.aggregations?.by_tactic),
      mitreByTactic,
      timeline: os
        .sourceHits(timelineHits)
        .filter((e) => e.entity_value && !isJunkEntity(e.entity_value) && !isFixtureEntity(e.entity_value))
        .map((e) => {
          const row = mapSourceToIncidentShape(e);
          const score = incidentScore(row.calculated_score ?? row.incident_score ?? row.score);
          const mods = (row.modules || []).filter(Boolean).join(" + ");
          const status = row.status || "unknown";
          return {
            id: row.id,
            time: row.first_seen || row["@timestamp"] || row.last_seen,
            event: row.title || `${row.severity || ""} ${row.entity_type || ""}:${row.entity_value}`.trim(),
            severity: row.severity || "info",
            source: [row.entity_type, mods, score ? `score ${score}` : "", status].filter(Boolean).join(" · "),
            module: mods,
            entity_value: row.entity_value,
            reviewed: status !== "open",
            verdict: row.close_reason || row.analyst_action || status,
            status,
          };
        }),
      incidentTrend: {
        daily: incidentDaily.map((d) => d.count),
        points: incidentDaily,
        total: incidentDaily.reduce((s, d) => s + d.count, 0),
        avg: incidentDaily.length
          ? Math.round(incidentDaily.reduce((s, d) => s + d.count, 0) / incidentDaily.length)
          : 0,
        peak: incidentDaily.reduce((m, d) => Math.max(m, d.count), 0),
      },
      alertHeatmap: heat,
    };

  if (part === "panels") {
    return { ...rangeFields(range), generatedAt, panels };
  }

  const baselineTypes = termsMap(baselines.aggregations?.types);
  const totalAlerts =
    featureCount || os.hitsTotal(detAgg) || (await countDetectionsInWindow(range));
  const highConfidenceAlerts = bucketCount(detAgg.aggregations?.high_conf);
  const criticalAlerts = openCritical;
  const alertsTrendPercent = clampChange(changePercent(sparkFromHistogram(detAgg.aggregations?.timeline)));
  const criticalAlertsTrendPercent = clampChange(
    changePercent(sparkFromHistogram(detAgg.aggregations?.critical_sev?.timeline))
  );
  const monitoredEntities =
    os.hitsTotal(entityRisk) ||
    Object.values(baselineTypes).reduce((s, b) => s + bucketCount(b), 0);
  const eps = Number(detectionsMinute.count) || 0;
  const sensors = Number(hostsCard.aggregations?.hosts?.value) || 0;
  const lastHit = lastDetection?.hits?.hits?.[0]?._source;
  const lastTs = lastHit?.["@timestamp"];
  const ageSec = lastTs ? Math.max(0, (Date.now() - Date.parse(lastTs)) / 1000) : null;
  let systemHealth = 0;
  if (ageSec != null && Number.isFinite(ageSec)) {
    if (ageSec <= 30) systemHealth = 100;
    else if (ageSec >= 900) systemHealth = 0;
    else systemHealth = Math.round(100 * (1 - (ageSec - 30) / 870));
  }

  return {
    ...rangeFields(range),
    generatedAt,
    header: {
      threatLevel: threatLevelFrom(openCritical, openHigh, openIncidents),
      threatLabels: ["Low", "Guarded", "Elevated", "High", "Severe"],
      activeIncidents: openIncidents,
      closedIncidents,
      incidentsInWindow,
      openHighIncidents: openHigh,
      openMediumIncidents: openMedium,
      openCriticalIncidents: openCritical,
      criticalAlerts,
      alertsTrendPercent,
      criticalAlertsTrendPercent,
      openAlerts: totalAlerts,
      totalAlerts,
      highConfidenceAlerts,
      highConfidenceRate:
        totalAlerts > 0
          ? Math.round((highConfidenceAlerts / totalAlerts) * 1000) / 10
          : 0,
      monitoredEntities,
      systemHealth,
      ingestLagSec: ageSec == null ? null : Math.round(ageSec),
      eps,
      sensors,
      lastSync: lastTs || null,
    },
    kpis,
    panels,
  };
}

function peerHighRiskCount(peers, _riskHigh) {
  return (Array.isArray(peers) ? peers : []).reduce(
    (sum, group) => sum + Math.max(0, Number(group.outlier_count) || 0),
    0
  );
}

function peerOutlierRate(peers) {
  const rows = Array.isArray(peers) ? peers : [];
  const members = rows.reduce((sum, group) => sum + Math.max(0, Number(group.member_count) || 0), 0);
  const outliers = rows.reduce((sum, group) => sum + Math.max(0, Number(group.outlier_count) || 0), 0);
  return members > 0 ? Math.round(Math.min(100, (outliers / members) * 100) * 10) / 10 : 0;
}

module.exports = {
  getDashboard,
  getDashboardKpisList,
  getDashboardModuleKpis,
  getRiskyUsersRoster,
  getRiskyHostsRoster,
  getRiskyIpsRoster,
  loadKpiContext,
  buildDashboardKpis,
  isFixtureEntity,
  clampPct,
  hostDetectionSummary,
  hostsForIps,
  riskLevelFromScore,
  effectiveDetectionScore,
  peerHighRiskCount,
  peerOutlierRate,
};
