const { isJunkEntity, incidentScore } = require("./summary");
const { det: df, term, terms } = require("./fields");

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

/** ES filter aligned with isReviewableAlertEntity for heatmap / window drill-down parity. */
function reviewableDetectionMustNot() {
  return [
    { terms: { [df("entity_value")]: ["0.0.0.0", "127.0.0.1", "::1", "255.255.255.255", "unknown", "-"] } },
    { term: { [df("entity_type")]: "distribution" } },
    { terms: { [df("entity_value")]: ["process", "user", "host", "source_ip", "destination_ip"] } },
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

/** Dashboard “incident” board — same index as alerts (`INDICES.detections`). */
function liveDetectionBoardQuery(...must) {
  return {
    bool: {
      must: must.filter(Boolean),
      must_not: [...reviewableDetectionMustNot(), ...detectionFixtureMustNot()],
    },
  };
}

function unreviewedDetectionFilter() {
  return { bool: { must_not: [{ exists: { field: df("analyst_verdict") } }] } };
}

/** KPI card 01 + open-critical drill — same bucket as dashboard `open_critical`. */
function openCriticalDetectionFilter() {
  return {
    bool: {
      must: [term(df, "severity", "critical"), unreviewedDetectionFilter()],
    },
  };
}

/** Hero high card — unreviewed high severity detections. */
function openHighDetectionFilter() {
  return {
    bool: {
      must: [term(df, "severity", "high"), unreviewedDetectionFilter()],
    },
  };
}

function reviewedDetectionFilter() {
  return { exists: { field: df("analyst_verdict") } };
}

/** Maps legacy incident drill `status=open|closed` to detection review state. */
function detectionStatusFilter(status) {
  const s = String(status || "").toLowerCase();
  if (s === "open") return unreviewedDetectionFilter();
  if (s === "closed") return { bool: { must: [reviewedDetectionFilter()] } };
  return null;
}

function mapSourceToIncidentShape(raw) {
  const i = raw && typeof raw === "object" ? raw : {};
  const reviewed = Boolean(i.analyst_verdict);
  const mods = Array.isArray(i.modules) ? i.modules : i.module ? [i.module] : [];
  return {
    ...i,
    id: i.id || i.incident_id,
    incident_id: i.incident_id || i.id,
    status: reviewed ? "closed" : "open",
    modules: mods,
    detectors: i.detectors || (i.detector_name ? [i.detector_name] : []),
    first_seen: i.first_seen || i.event_time || i["@timestamp"],
    last_seen: i.last_seen || i["@timestamp"],
    calculated_score: i.calculated_score ?? i.score,
    incident_score: i.incident_score ?? i.score,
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
    score: incidentScore(i.calculated_score ?? i.incident_score ?? i.score ?? i.confidence_score),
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
  reviewableDetectionMustNot,
  liveDetectionBoardQuery,
  unreviewedDetectionFilter,
  reviewedDetectionFilter,
  detectionStatusFilter,
  mapSourceToIncidentShape,
  mapSourceToIncidentListItem,
  openCriticalDetectionFilter,
  openHighDetectionFilter,
  LOW_SEVERITY_LEVELS,
  severityMustClause,
};
