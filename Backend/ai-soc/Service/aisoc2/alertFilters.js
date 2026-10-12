const { isJunkEntity, incidentScore } = require("./summary");
const { det: df, inc: inf, term, terms } = require("./fields");

/** Matches dashboard `severityBreakdown.low` (low + informational + info). */
const LOW_SEVERITY_LEVELS = ["low", "informational", "info"];

function severityMustClause(severity, sevList = []) {
  const normalized = Array.isArray(sevList)
    ? sevList.map((s) => String(s).toLowerCase()).filter(Boolean)
    : [];
  if (normalized.length) {
    const expanded = normalized.includes("low")
      ? [...new Set([...normalized, ...LOW_SEVERITY_LEVELS])]
      : normalized;
    return terms(df, "severity", expanded);
  }
  const sev = String(severity || "").toLowerCase();
  if (!sev) return null;
  if (sev === "low") return terms(df, "severity", LOW_SEVERITY_LEVELS);
  return term(df, "severity", sev);
}

function isDimensionStub(d) {
  const et = String(d.entity_type || "").toLowerCase();
  const ev = String(d.entity_value || "").toLowerCase();
  const mod = String(d.module || "");
  if (mod === "peer_group_analysis") return false;
  if (ev.startsWith("catalogqa_")) return false;
  if (et === "distribution") return true;
  return ["process", "user", "host", "source_ip", "destination_ip"].includes(ev);
}

function isReviewableAlertEntity(d) {
  return !isJunkEntity(d.entity_value) && !isDimensionStub(d);
}

/** Detection window — event_time = when the alert fired (tbsiem-detections-v8 has no top-level first_seen). */
function detectionWindowRange(gte, lte = "now") {
  return {
    bool: {
      should: [
        { range: { event_time: { gte, lte } } },
        { range: { first_seen: { gte, lte } } },
      ],
      minimum_should_match: 1,
    },
  };
}

/** Stored severity field — high + critical (do not derive from score). */
function highSeverityDetectionFilter() {
  return terms(df, "severity", ["high", "critical"]);
}

/** KPI card 01 + hero high card — stored severity high only. */
function highOnlyDetectionFilter() {
  return term(df, "severity", "high");
}

const BRUTE_FORCE_DETECTORS = [
  "sequence_auth_failure_then_success",
  "sequence_authentication_flow",
  "sequence_suspicious_workflow:bruteforce_then_lateral",
  "behavior_login_failure_ratio",
  "robotic_credential_stuffing",
  "robotic_scripted_login",
  "robotic_account_enumeration",
];

function bruteForceDetectionMust() {
  return terms(df, "detector_name", BRUTE_FORCE_DETECTORS);
}

function privilegeEscalationMust() {
  return { term: { "evidence.mitre_tactic.keyword": "privilege-escalation" } };
}

/** Incident board window — activity time on last_seen. */
function incidentLastSeenWindow(gte, lte = "now") {
  return { range: { last_seen: { gte, lte } } };
}

/** ES filter aligned with isReviewableAlertEntity for heatmap / window drill-down parity. */
function reviewableDetectionMustNot() {
  return [
    { terms: { [df("entity_value")]: ["0.0.0.0", "127.0.0.1", "::1", "255.255.255.255", "unknown", "-"] } },
    { term: { [df("entity_type")]: "distribution" } },
    { terms: { [df("entity_value")]: ["process", "user", "host", "source_ip", "destination_ip"] } },
  ];
}

function incidentFixtureMustNot() {
  const f = inf("entity_value");
  return [
    { terms: { [inf("entity_value")]: ["0.0.0.0", "127.0.0.1", "::1", "255.255.255.255", "unknown", "-"] } },
    { terms: { [inf("entity_value")]: ["process", "user", "host", "source_ip", "destination_ip"] } },
    { prefix: { [f]: "smoke." } },
    { prefix: { [f]: "dummy." } },
    { prefix: { [f]: "DUMMY-" } },
    { prefix: { [f]: "dummy-" } },
    { prefix: { [f]: "raritytest_" } },
    { prefix: { [f]: "catalogqa_" } },
    { wildcard: { [f]: "*.corp.local" } },
  ];
}

function detectionFixtureMustNot() {
  const f = df("entity_value");
  return [
    { prefix: { [f]: "smoke." } },
    { prefix: { [f]: "dummy." } },
    { prefix: { [f]: "DUMMY-" } },
    { prefix: { [f]: "dummy-" } },
    { prefix: { [f]: "raritytest_" } },
    { prefix: { [f]: "catalogqa_" } },
    { wildcard: { [f]: "*.corp.local" } },
  ];
}

/** Alert board — `tbsiem-detections-v8`. */
function liveDetectionBoardQuery(...must) {
  return {
    bool: {
      must: must.filter(Boolean),
      must_not: [...reviewableDetectionMustNot(), ...detectionFixtureMustNot()],
    },
  };
}

/** Incident board — `tbsiem-incidents-v8` (§6.8). */
function liveIncidentBoardQuery(...must) {
  return {
    bool: {
      must: must.filter(Boolean),
      must_not: incidentFixtureMustNot(),
    },
  };
}

/** Unreviewed = no `analyst_action` on detection (SSOT § detections). */
function unreviewedDetectionFilter() {
  return { bool: { must_not: [{ exists: { field: "analyst_action" } }] } };
}

function openIncidentFilter() {
  return { bool: { must_not: [{ term: { [inf("status")]: "closed" } }] } };
}

function closedIncidentFilter() {
  return { term: { [inf("status")]: "closed" } };
}

function unreviewedIncidentFilter() {
  return openIncidentFilter();
}

function reviewedIncidentFilter() {
  return closedIncidentFilter();
}

/** KPI card 01 + open-critical drill — detections (alerts). */
function openCriticalDetectionFilter() {
  return {
    bool: {
      must: [term(df, "severity", "critical"), unreviewedDetectionFilter()],
    },
  };
}

/** Incident board open-critical — `tbsiem-incidents-v8`. */
function openCriticalIncidentFilter() {
  return {
    bool: {
      must: [term(inf, "severity", "critical"), openIncidentFilter()],
    },
  };
}

function openHighDetectionFilter() {
  return {
    bool: {
      must: [term(df, "severity", "high"), unreviewedDetectionFilter()],
    },
  };
}

function openHighIncidentFilter() {
  return {
    bool: {
      must: [term(inf, "severity", "high"), openIncidentFilter()],
    },
  };
}

function reviewedDetectionFilter() {
  return { exists: { field: "analyst_action" } };
}

function detectionStatusFilter(status) {
  const s = String(status || "").toLowerCase();
  if (s === "open") return unreviewedDetectionFilter();
  if (s === "closed") return { bool: { must: [reviewedDetectionFilter()] } };
  return null;
}

function incidentStatusFilter(status) {
  const s = String(status || "").toLowerCase();
  if (s === "open") return openIncidentFilter();
  if (s === "closed") return closedIncidentFilter();
  return null;
}

function mapSourceToIncidentShape(raw) {
  const i = raw && typeof raw === "object" ? raw : {};
  const id = i.id || i.incident_id;
  const statusRaw = String(i.status || "").toLowerCase();
  const status =
    statusRaw === "open" || statusRaw === "closed"
      ? statusRaw
      : i.closed_at || i.analyst_action
        ? "closed"
        : "open";
  const mods = Array.isArray(i.modules) ? i.modules : i.module ? [i.module] : [];
  const score = i.incident_score ?? i.correlation_score ?? i.score;
  return {
    ...i,
    id,
    incident_id: i.incident_id || id,
    status,
    modules: mods,
    detectors: Array.isArray(i.detectors) ? i.detectors : i.detector_name ? [i.detector_name] : [],
    first_seen: i.first_seen || i["@timestamp"],
    last_seen: i.last_seen || i.closed_at || i["@timestamp"],
    calculated_score: i.calculated_score ?? score,
    incident_score: score,
    correlation_score: i.correlation_score ?? null,
  };
}

function mapSourceToIncidentListItem(raw) {
  const i = mapSourceToIncidentShape(raw);
  return {
    id: i.incident_id || i.id,
    time: i.first_seen || i["@timestamp"] || i.last_seen,
    entity_type: i.entity_type,
    entity_value: i.entity_value,
    severity: i.severity,
    score: incidentScore(i.calculated_score ?? i.incident_score ?? i.correlation_score),
    title: i.title || `${i.severity || ""} ${i.entity_type || ""}:${i.entity_value || ""}`.trim(),
    status: i.status || "",
    modules: i.modules || [],
    detectors: i.detectors || [],
    close_reason: i.close_reason || null,
  };
}

module.exports = {
  isDimensionStub,
  isReviewableAlertEntity,
  detectionWindowRange,
  highSeverityDetectionFilter,
  highOnlyDetectionFilter,
  bruteForceDetectionMust,
  privilegeEscalationMust,
  BRUTE_FORCE_DETECTORS,
  incidentLastSeenWindow,
  reviewableDetectionMustNot,
  liveDetectionBoardQuery,
  liveIncidentBoardQuery,
  unreviewedDetectionFilter,
  reviewedDetectionFilter,
  detectionStatusFilter,
  openIncidentFilter,
  closedIncidentFilter,
  unreviewedIncidentFilter,
  reviewedIncidentFilter,
  incidentStatusFilter,
  mapSourceToIncidentShape,
  mapSourceToIncidentListItem,
  openCriticalDetectionFilter,
  openHighDetectionFilter,
  openCriticalIncidentFilter,
  openHighIncidentFilter,
  LOW_SEVERITY_LEVELS,
  severityMustClause,
};
