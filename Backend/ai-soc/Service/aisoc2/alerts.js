const crypto = require("crypto");
const os = require("./os");
const {
  buildSummary,
  alertTitle,
  explainHowFired,
  enrichHowFired,
  describeWhatRan,
  explainIncident,
  incidentTakeaways,
  incidentScore,
  buildIncidentBreakdown,
} = require("./summary");
const { buildEvidenceChips } = require("./evidence");
const { MODULE_BY_ID, rangeToGte } = require("./modules");
const { parsePagination } = require("../../Utils/pagination");
const { listResult } = require("./listResult");
const { buildMitreMustClause } = require("./mitreQuery");

function attachEvidenceChips(row) {
  const ev = row.detection?.evidence;
  return {
    ...row,
    evidenceChips: buildEvidenceChips(ev && typeof ev === "object" ? ev : {}),
  };
}

function entityRiskSnap(erHit) {
  if (!erHit) return null;
  const score = Math.round((Number(erHit.risk_score) || 0) * 10) / 10;
  if (score <= 0) return null;
  const level = String(erHit.risk_level || riskLevelFromScore(score)).toLowerCase();
  return { score, level };
}

async function finishAlertDetail(payload) {
  const det = payload.detection;
  let entityRisk = null;
  if (det?.entity_type && det?.entity_value) {
    entityRisk = entityRiskSnap(await fetchEntityRisk(det.entity_type, det.entity_value));
  }
  return attachEvidenceChips(entityRisk ? { ...payload, entityRisk } : payload);
}
const { hostDetectionSummary, hostsForIps, riskLevelFromScore } = require("./dashboard");
const { FP_VERDICTS, ALLOWED_VERDICTS, muteDecision } = require("./mute");

function processBasename(value) {
  const s = String(value || "").trim();
  if (!s) return "";
  return (s.split(/[/\\]/).pop() || s).toLowerCase();
}

function normalizeWindowsPath(value) {
  return String(value || "").replace(/\\\\/g, "\\");
}

function userFromWindowsPath(value) {
  const m = normalizeWindowsPath(value).match(/[\\/]Users[\\/]([^\\/]+)/i);
  return m ? m[1].trim() : "";
}

/** user||cursor.exe — used by engines to learn per-user process volume as expected. */
function usageProcessKeyFromDetection(det) {
  const ev = det?.evidence && typeof det.evidence === "object" ? det.evidence : {};
  const et = String(det?.entity_type || "").toLowerCase();
  const evVal = normalizeWindowsPath(String(det?.entity_value || "").trim());
  const user =
    et === "user"
      ? evVal
      : String(ev.user || ev.user_name || ev.username || userFromWindowsPath(evVal) || "").trim();
  let proc = String(ev.process || ev.process_name || "").trim();
  if (!proc && et === "process") proc = evVal;
  if (!proc && et === "process_path") proc = evVal;
  if (!proc && et === "process_pair") {
    const parts = evVal.split("|");
    proc = parts.find((p) => /cursor/i.test(p)) || parts[0] || evVal;
  }
  if (!user && et === "process_pair") {
    for (const part of evVal.split("|")) {
      const u = userFromWindowsPath(part);
      if (u) {
        return usageProcessKeyFromDetection({ ...det, entity_type: "process", entity_value: part, evidence: ev });
      }
    }
  }
  if (!user || !proc) return { usage_process_key: "", process_basename: "", user: user || "" };
  const bn = processBasename(proc);
  return {
    usage_process_key: bn ? `${user}||${bn}` : "",
    process_basename: bn,
    user,
  };
}
const { upsertAnalystFeedbackFromReview } = require("./policies");
const { REVIEWER, SUPPRESS_TTL_SEC, SIEM_DISCOVER_URL } = require("./config");
const { det: df, er: ef, inc: inf, cor: cf, term, terms } = require("./fields");
const { featureBoolQuery } = require("./baselines");
const {
  isDimensionStub,
  isReviewableAlertEntity,
  reviewableDetectionMustNot,
  liveIncidentBoardQuery,
  detectionStatusFilter,
  incidentStatusFilter,
  mapSourceToIncidentShape,
  mapSourceToIncidentListItem,
  severityMustClause,
} = require("./alertFilters");
const { getPeerGroup, describePeerDeviations } = require("./peers");
const { loadActiveEntitySets, hasFeatureActivity } = require("./activeEntities");
const { heatmapCellWindows, heatmapCellLabel } = require("./heatmap");
const { countListableDetections, countModelAlertsInWindow } = require("./alertCounts");

/** SSOT: detections carry `analyst_action` (text); `verdict` lives on reviews index. */
function verdictFromDetection(d) {
  if (d?.analyst_verdict) return String(d.analyst_verdict).toLowerCase();
  const m = String(d?.analyst_action || "").match(/Reviewed \(([^)]+)\)/i);
  return m ? m[1].toLowerCase() : null;
}

function reviewedDetection(d) {
  return Boolean(d?.analyst_action || d?.analyst_verdict);
}

/** Drop alerts for entities with no feature logs in the dashboard range (stale peer risk). */
const DET_ALERT_SOURCE = [
  "event_time",
  "@timestamp",
  "module",
  "detector_name",
  "detector_category",
  "entity_type",
  "entity_value",
  "severity",
  "score",
  "confidence_score",
  "reason",
  "explanation",
  "evidence",
  "analyst_action",
  "source_id",
  "source_index",
];

const DET_ALERT_SORT = [
  { event_time: { order: "desc", missing: "_last", unmapped_type: "date" } },
  { "@timestamp": "desc" },
  { _id: "desc" },
];

/** OS page is pre-filter; walk batches until `limit` reviewable + in-range entities (or exhaust index). */
async function collectReviewableDetectionPage({
  must,
  lim,
  skip,
  range,
  kpiKey,
  module,
  mitre,
  recentM,
  skipActivityFilter = false,
}) {
  const skipTarget = recentM > 0 ? 0 : skip;
  const batchSize = recentM > 0
    ? Math.min(Math.max(lim * 4, lim), 200)
    : Math.min(Math.max(lim * 2, 80), 200);
  const maxBatches = recentM > 0 ? 1 : 15;
  const maxOsRows = 3000;

  const mapDetAlerts = async (rows) => {
    const riskById = await loadRiskForDetections(rows);
    return rows.map((raw) => {
      const d = applyRisk(raw, riskById.get(raw.id));
      const severity = raw.severity || d.severity;
      return {
        id: d.id,
        time: d.event_time || d["@timestamp"],
        module: d.module,
        category: MODULE_BY_ID[d.module]?.category || d.module,
        detector_name: d.detector_name,
        entity_type: d.entity_type,
        entity_value: d.entity_value,
        severity,
        score: d.score,
        confidence_score: d.confidence_score,
        title: alertTitle(d),
        summary: buildSummary(d),
        howFired: explainHowFired(d),
        self_baseline_consistent: Boolean(d.self_baseline_consistent),
        risk_applied: Boolean(d.risk_applied),
        verdict: verdictFromDetection(d),
        reviewed: reviewedDetection(d),
      };
    });
  };

  const out = [];
  const seenIds = new Set();
  let skipped = 0;
  let osFrom = 0;
  let total = 0;
  let osScanned = 0;

  for (let batch = 0; batch < maxBatches && out.length < lim && osScanned < maxOsRows; batch++) {
    const resp = await os.search(os.INDICES.detections, {
      from: osFrom,
      size: batchSize,
      track_total_hits: true,
      query: { bool: { must, must_not: reviewableDetectionMustNot() } },
      sort: DET_ALERT_SORT,
      _source: DET_ALERT_SOURCE,
    });
    total = os.hitsTotal(resp) || total;
    const hits = os.sourceHits(resp).filter(isReviewableAlertEntity);
    if (!hits.length) {
      osFrom += batchSize;
      osScanned += batchSize;
      if (osFrom >= total) break;
      continue;
    }
    const mapped = await mapDetAlerts(hits);
    const ranked = prioritizeByKpi(mapped, kpiKey, module);
    const activity = skipActivityFilter
      ? ranked
      : await filterAlertsByFeatureActivity(ranked, range);
    for (const row of activity) {
      const rowId = row?.id;
      if (rowId && seenIds.has(rowId)) continue;
      if (skipped < skipTarget) {
        skipped++;
        if (rowId) seenIds.add(rowId);
        continue;
      }
      if (rowId) seenIds.add(rowId);
      out.push(row);
      if (out.length >= lim) break;
    }
    osFrom += batchSize;
    osScanned += batchSize;
    if (osFrom >= total) break;
  }

  return { out, total };
}

function privilegeEscalationMust() {
  return {
    bool: {
      should: [
        { term: { "evidence.mitre_technique.keyword": "T1548" } },
        { wildcard: { [df("detector_name")]: "*privilege*" } },
        { wildcard: { [df("detector_name")]: "*peer_privilege*" } },
      ],
      minimum_should_match: 1,
    },
  };
}

/** KPI drill-down + live recent strip skip feature-activity gate (show what OS indexed). */
function drillSkipsFeatureActivity({
  recentM,
  severities,
  severity,
  detector,
  mitre,
  mitreTechniques,
  module,
  entity,
  kpiKey,
}) {
  if (recentM > 0) return true;
  const sevList = Array.isArray(severities)
    ? severities.map((s) => String(s).toLowerCase()).filter(Boolean)
    : [];
  const techIds = Array.isArray(mitreTechniques)
    ? mitreTechniques.map((x) => String(x || "").trim()).filter(Boolean)
    : mitreTechniques
      ? String(mitreTechniques)
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
  return Boolean(
    sevList.length ||
      severity ||
      detector ||
      mitre ||
      techIds.length ||
      module ||
      entity ||
      kpiKey
  );
}

async function gateFeatureActivity(alerts, range, skip) {
  if (skip) return alerts || [];
  return filterAlertsByFeatureActivity(alerts, range);
}

async function filterAlertsByFeatureActivity(alerts, rangeOrGte) {
  const active = await loadActiveEntitySets(rangeOrGte || "24h");
  return (alerts || []).filter((a) => {
    const t = String(a.entity_type || "").toLowerCase();
    const mod = String(a.module || "").toLowerCase();
    // DNS / TI / hash entities are not endpoint feature keys — keep them reviewable.
    if (
      mod === "algo_generated_domain" ||
      t === "domain" ||
      t === "url" ||
      t === "hash" ||
      t === "file_hash" ||
      t.includes("domain")
    ) {
      return true;
    }
    return hasFeatureActivity(a.entity_value, a.entity_type || "user", active);
  });
}

function reviewIdFor(detectionId) {
  return crypto.createHash("sha256").update(`review|${detectionId}`).digest("hex").slice(0, 32);
}

const RISK_ALERT_SOURCE = [
  "@timestamp",
  "event_time",
  "module",
  "detector_name",
  "detector_category",
  "entity_type",
  "entity_value",
  "risk_score",
  "risk_level",
  "confidence_score",
  "reason",
  "explanation",
  "evidence",
  "source_detection_id",
  "self_baseline_consistent",
];

function mapRiskRowToAlert(r) {
  const det = {
    id: r.source_detection_id || r.id,
    module: r.module,
    detector_name: r.detector_name,
    entity_type: r.entity_type,
    entity_value: r.entity_value,
    severity: r.risk_level,
    score: r.risk_score,
    confidence_score: r.confidence_score,
    reason: r.reason,
    explanation: r.explanation,
    evidence: r.evidence,
    event_time: r.event_time,
    "@timestamp": r["@timestamp"],
    risk_applied: true,
  };
  return {
    id: det.id,
    time: det.event_time || det["@timestamp"],
    module: det.module,
    category: MODULE_BY_ID[det.module]?.category || det.module,
    detector_name: det.detector_name,
    entity_type: det.entity_type,
    entity_value: det.entity_value,
    severity: det.severity,
    score: det.score,
    confidence_score: det.confidence_score,
    title: alertTitle(det),
    summary: buildSummary(det),
    howFired: explainHowFired(det),
    self_baseline_consistent: Boolean(r.self_baseline_consistent),
    risk_applied: true,
    verdict: null,
    reviewed: false,
  };
}

async function listRiskAlerts({ gte, module, entity, limit = 40, primaryOnly = false, excludePrimary = false }) {
  const must = [{ range: { "@timestamp": { gte, lte: "now" } } }, { term: { module } }];
  if (entity) {
    const base = String(entity).split(/[/\\]/).pop() || entity;
    must.push({
      bool: {
        should: [{ term: { entity_value: entity } }, { term: { entity_value: base } }],
        minimum_should_match: 1,
      },
    });
  }
  if (primaryOnly === "high") {
    must.push({ terms: { risk_level: ["high", "critical"] } });
  } else if (primaryOnly === "high_conf") {
    must.push({ range: { confidence_score: { gte: 80 } } });
  }
  const mustNot = [];
  if (excludePrimary === "high") {
    mustNot.push({ terms: { risk_level: ["high", "critical"] } });
  } else if (excludePrimary === "high_conf") {
    mustNot.push({ range: { confidence_score: { gte: 80 } } });
  }
  // Over-fetch then collapse to unique source_detection_id (card counts unique signals).
  const fetchSize = Math.min(Math.max(Number(limit) || 40, 40) * 4, 400);
  const resp = await os.search(os.INDICES.risk, {
    size: fetchSize,
    query: { bool: { must, ...(mustNot.length ? { must_not: mustNot } : {}) } },
    sort: [{ risk_score: "desc" }, { "@timestamp": "desc" }],
    collapse: { field: "source_detection_id" },
    _source: RISK_ALERT_SOURCE,
  });
  const seen = new Set();
  const out = [];
  for (const r of os.sourceHits(resp)) {
    if (!isReviewableAlertEntity(r)) continue;
    const id = r.source_detection_id || r.id;
    if (seen.has(id)) continue;
    seen.add(id);
    const row = mapRiskRowToAlert(r);
    row.kpiMatch = Boolean(primaryOnly) || !excludePrimary;
    if (excludePrimary) row.kpiMatch = false;
    out.push(row);
    if (out.length >= (Number(limit) || 40)) break;
  }
  return out;
}

/** Unique risk signals (matches listRiskAlerts collapse on source_detection_id). */
async function countRiskAlertSignals({
  gte,
  module,
  entity,
  primaryOnly = false,
  excludePrimary = false,
} = {}) {
  const must = [{ range: { "@timestamp": { gte, lte: "now" } } }, { term: { module } }];
  if (entity) {
    const base = String(entity).split(/[/\\]/).pop() || entity;
    must.push({
      bool: {
        should: [{ term: { entity_value: entity } }, { term: { entity_value: base } }],
        minimum_should_match: 1,
      },
    });
  }
  if (primaryOnly === "high") {
    must.push({ terms: { risk_level: ["high", "critical"] } });
  } else if (primaryOnly === "high_conf") {
    must.push({ range: { confidence_score: { gte: 80 } } });
  }
  const mustNot = [];
  if (excludePrimary === "high") {
    mustNot.push({ terms: { risk_level: ["high", "critical"] } });
  } else if (excludePrimary === "high_conf") {
    mustNot.push({ range: { confidence_score: { gte: 80 } } });
  }
  const resp = await os.search(os.INDICES.risk, {
    size: 0,
    query: { bool: { must, ...(mustNot.length ? { must_not: mustNot } : {}) } },
    aggs: {
      unique: { cardinality: { field: "source_detection_id", precision_threshold: 400 } },
    },
  });
  const n = resp?.aggregations?.unique?.value;
  if (Number.isFinite(n) && n >= 0) return n;
  return os.hitsTotal(resp);
}

/** KPI highRisk/high_conf list when risk index has no matching rows (detections still do). */
async function listDetectionKpiAlerts({ gte, module, limit = 40, primaryOnly = "high", entityType } = {}) {
  const must = [
    { range: { "@timestamp": { gte, lte: "now" } } },
    term(df, "module", module),
  ];
  if (entityType) must.push(term(df, "entity_type", String(entityType).toLowerCase()));
  if (primaryOnly === "high_conf") {
    must.push({ range: { confidence_score: { gte: 80 } } });
  } else {
    must.push(terms(df, "severity", ["high", "critical"]));
  }
  const resp = await os.search(os.INDICES.detections, {
    size: Math.min(Math.max(Number(limit) || 40, 40), 100),
    query: { bool: { must } },
    sort: [{ "@timestamp": "desc" }],
    _source: [
      "event_time",
      "@timestamp",
      "module",
      "detector_name",
      "detector_category",
      "entity_type",
      "entity_value",
      "severity",
      "score",
      "confidence_score",
      "reason",
      "explanation",
      "evidence",
      "analyst_action",
    ],
  });
  const rows = os.sourceHits(resp).filter(isReviewableAlertEntity);
  const riskById = await loadRiskForDetections(rows);
  return rows.map((raw) => {
    const d = applyRisk(raw, riskById.get(raw.id));
    // Keep the detection severity that matched the KPI filter — risk_level can be
    // medium/low even when the detection is still high/critical (risk lag).
    const severity = raw.severity || d.severity;
    return {
      id: d.id,
      time: d.event_time || d["@timestamp"],
      module: d.module,
      category: MODULE_BY_ID[d.module]?.category || d.module,
      detector_name: d.detector_name,
      entity_type: d.entity_type,
      entity_value: d.entity_value,
      severity,
      score: d.score,
      confidence_score: d.confidence_score,
      title: alertTitle({ ...d, severity }),
      summary: buildSummary({ ...d, severity }),
      howFired: explainHowFired({ ...d, severity }),
      self_baseline_consistent: Boolean(d.self_baseline_consistent),
      risk_applied: Boolean(d.risk_applied),
      verdict: verdictFromDetection(d),
      reviewed: reviewedDetection(d),
      kpiMatch: true,
    };
  });
}

function alertMatchesKpi(a, kpiKey, module) {
  if (!kpiKey || kpiKey === "rate") return true;
  if (kpiKey === "unusualUsers") {
    if (module !== "behavior_analysis") return false;
    const et = String(a.entity_type || "").toLowerCase();
    const sev = String(a.severity || "").toLowerCase();
    return et === "user" && (sev === "high" || sev === "critical");
  }
  if (kpiKey === "highRisk") {
    if (module === "string_comparators") return Number(a.confidence_score) >= 80;
    const sev = String(a.severity || "").toLowerCase();
    return sev === "high" || sev === "critical";
  }
  if (kpiKey === "conversion") {
    // Review-TP cards (string/peer/rarity/DGA) vs incident-conversion cards (behavior/robotic/sequence).
    const reviewBased = new Set([
      "string_comparators",
      "peer_group_analysis",
      "event_rarity",
      "algo_generated_domain",
    ]);
    if (!reviewBased.has(module)) return true;
    const v = String(a.verdict || "").toLowerCase();
    return v === "tp" || v === "true_positive" || Boolean(a.reviewed);
  }
  return true;
}

function prioritizeByKpi(alerts, kpiKey, module) {
  if (!kpiKey || kpiKey === "rate") {
    return alerts.map((a) => ({ ...a, kpiMatch: true }));
  }
  const primary = [];
  const related = [];
  for (const a of alerts) {
    if (alertMatchesKpi(a, kpiKey, module)) primary.push({ ...a, kpiMatch: true });
    else related.push({ ...a, kpiMatch: false });
  }
  return [...primary, ...related];
}

function peerOutlierId(groupId, entityValue) {
  return `peer-outlier|${groupId}|${encodeURIComponent(entityValue)}`;
}

function buildPeerOutlierAlert(group, member) {
  const groupId = String(group.id || "");
  const name = String(member.name || "");
  const score = Number(member.score) || 0;
  const fromDevs = (member.deviations || []).map((d) => d.detector).filter(Boolean);
  const detectors = fromDevs.length
    ? fromDevs
    : (Array.isArray(member.detectors) ? member.detectors : []);
  const detector = detectors[0] || "peer_group_outlier";
  const signalText = detectors.length ? detectors.join(", ") : "peer baseline deviation";
  const groupLabel = group.label || "peer group";
  const typeLabel = group.typeLabel || "peer group";
  const whyLines = describePeerDeviations(member, { groupLabel, limit: 5 });
  const topWhy = whyLines[0] || "behavior differs from peer baseline";
  const summary = `${name} drifted from the ${groupLabel} peer baseline (score ${score}). Top difference: ${topWhy}.`;
  return {
    id: peerOutlierId(groupId, name),
    time: group.updatedAt || null,
    module: "peer_group_analysis",
    category: MODULE_BY_ID.peer_group_analysis?.category || "Peer Group Analysis",
    detector_name: detector,
    entity_type: "user",
    entity_value: name,
    severity: member.level || "informational",
    score,
    confidence_score: score,
    title: `Peer outlier · ${groupLabel}`,
    summary,
    howFired: {
      lines: [
        `${name} is an outlier in ${groupLabel} (${typeLabel}) with peer score ${score}.`,
        ...whyLines,
        detectors.length ? `Related detectors: ${signalText}.` : null,
      ].filter(Boolean),
      nextSteps: [
        "Compare login time, login volume, and after-hours activity with the peer median/P95.",
        "Confirm whether the spike is expected (on-call, migration, shared account) or suspicious.",
        "Open the peer group drawer for full benchmarks and other members.",
      ],
    },
    peerComparison: {
      groupId,
      groupLabel,
      typeLabel,
      deviations: Array.isArray(member.deviations) ? member.deviations : [],
      compare: member.compare || null,
    },
    self_baseline_consistent: false,
    risk_applied: false,
    verdict: null,
    reviewed: false,
    kpiMatch: true,
  };
}

async function listPeerOutlierAlerts({ gte, range = "24h", limit = 40 }) {
  const resp = await os.search(os.INDICES.peerGroups, {
    size: 100,
    query: {
      bool: {
        must: [
          { range: { "@timestamp": { gte, lte: "now" } } },
          { range: { outlier_count: { gt: 0 } } },
        ],
      },
    },
    sort: [{ peer_group_risk_score: "desc" }, { "@timestamp": "desc" }],
    _source: true,
  });
  const groups = os.sourceHits(resp);
  const rows = [];
  for (const src of groups) {
    const detail = await getPeerGroup(src.peer_group_id || src.id, { range });
    const group = {
      id: detail.id,
      label: detail.label,
      typeLabel: detail.typeLabel,
      score: detail.score,
      updatedAt: detail.updatedAt,
    };
    for (const member of detail.members.filter((m) => m.isOutlier)) {
      rows.push(buildPeerOutlierAlert(group, member));
      if (rows.length >= (Number(limit) || 40)) return rows;
    }
  }
  return rows;
}

async function listAlerts({
  range = "24h",
  module,
  unreviewed,
  entity,
  mitre,
  mitreTechniques,
  severity,
  severities,
  limit = 40,
  page = 1,
  kpiKey,
  recentMinutes,
  since,
  detector,
  detectorExact,
} = {}) {
  let gte = rangeToGte(range);
  const recentM = Number(recentMinutes);
  if (Number.isFinite(recentM) && recentM > 0) {
    const clamped = Math.min(Math.max(1, Math.floor(recentM)), 1440);
    gte = `now-${clamped}m`;
  }
  const { limit: lim, from: skip } = parsePagination({ page, limit });
  const skipActivityDrill = drillSkipsFeatureActivity({
    recentM,
    severities,
    severity,
    detector,
    mitre,
    mitreTechniques,
    module,
    entity,
    kpiKey,
  });
  const wantHigh = kpiKey === "highRisk";
  const primaryKind =
    wantHigh && module === "string_comparators" ? "high_conf" : wantHigh ? "high" : null;

  // Fast path for KPI "see what fired": prefer risk; fall back / merge detections when richer.
  // highRisk often counts detections.high_sev while risk has not scored those rows yet.
  if (module && !mitre && !entity && kpiKey && kpiKey !== "unusualUsers") {
    // Peer highRisk / rate cards count peer-group outliers — not raw peer_* risk docs.
    if (module === "peer_group_analysis" && (kpiKey === "highRisk" || kpiKey === "rate")) {
      const outliers = await listPeerOutlierAlerts({ gte, range, limit: lim });
      if (outliers.length) {
        return listResult(
          await gateFeatureActivity(
            outliers.map((a) => ({ ...a, kpiMatch: true })),
            range,
            skipActivityDrill
          )
        );
      }
      if (kpiKey === "highRisk") return listResult([]);
      // rate with no outliers: fall through to peer detections as supporting context
    }
    if (primaryKind) {
      const primary = await listRiskAlerts({
        gte,
        module,
        limit: lim,
        primaryOnly: primaryKind,
      });
      const fromDet = await listDetectionKpiAlerts({
        gte,
        module,
        limit: lim,
        primaryOnly: primaryKind,
      });
      if (!primary.length) return listResult(await gateFeatureActivity(fromDet, range, skipActivityDrill));
      if (!fromDet.length || primary.length >= lim) {
        return listResult(
          await gateFeatureActivity(
            primary.map((a) => ({ ...a, kpiMatch: true })),
            range,
            skipActivityDrill
          )
        );
      }
      // Merge risk + detection highs (dedupe by id), keep risk order first.
      const seen = new Set(primary.map((a) => a.id));
      const merged = primary.map((a) => ({ ...a, kpiMatch: true }));
      for (const a of fromDet) {
        if (seen.has(a.id)) continue;
        seen.add(a.id);
        merged.push(a);
        if (merged.length >= lim) break;
      }
      return listResult(await gateFeatureActivity(merged, range, skipActivityDrill));
    }
    // rate / conversion: only take risk-only shortcut when it fills the page
    const rows = await listRiskAlerts({ gte, module, limit: lim });
    if (rows.length >= lim) {
      return listResult(
        await gateFeatureActivity(prioritizeByKpi(rows, kpiKey, module), range, skipActivityDrill)
      );
    }
    // else fall through and let detections merge below
  }

  const must = await buildAlertMustAsync({
    gte,
    since,
    module,
    kpiKey,
    entity,
    detector,
    detectorExact,
    severity,
    severities,
    mitre,
    mitreTechniques,
    unreviewed,
  });

  const detPage = await collectReviewableDetectionPage({
    must,
    lim,
    skip,
    range,
    kpiKey,
    module,
    mitre,
    recentM,
    skipActivityFilter: skipActivityDrill,
  });
  const { out } = detPage;
  const total = await countListableDetections({
    must,
    range,
    skipActivityFilter: skipActivityDrill,
  });

  // Card 11 / unusualUsers is detection-scoped (user + high/critical); do not swap in risk rows.
  if (module && !mitre && kpiKey !== "unusualUsers") {
    let riskAlerts = [];
    if (primaryKind) {
      riskAlerts = (await listRiskAlerts({ gte, module, entity, limit: lim, primaryOnly: primaryKind })).map(
        (a) => ({ ...a, kpiMatch: true })
      );
    } else {
      riskAlerts = prioritizeByKpi(await listRiskAlerts({ gte, module, entity, limit: lim }), kpiKey, module);
    }
    if (riskAlerts.length) {
      // Prefer risk only when it covers the page or detections have nothing more useful.
      // Do NOT return a thin risk page for rate/conversion when detections are richer.
      if (!out.length || riskAlerts.length >= out.length || riskAlerts.length >= lim) {
        const items = await gateFeatureActivity(riskAlerts, range, skipActivityDrill);
        let listTotal = items.length;
        if (items.length >= lim) {
          listTotal = await countRiskAlertSignals({
            gte,
            module,
            entity,
            primaryOnly: primaryKind || false,
          });
        }
        return listResult(items, listTotal);
      }
    }
  }

  if (out.length) return listResult(out, total);
  return listResult([], total);
}

/** Distinct detector names for the drill scope (detector/severity picks ignored) — drawer dropdown. */
async function listAlertDetectors({
  range = "24h",
  module,
  unreviewed,
  entity,
  mitre,
  mitreTechniques,
  kpiKey,
  detector,
} = {}) {
  const must = await buildAlertMustAsync({
    gte: rangeToGte(range),
    module,
    kpiKey,
    entity,
    detector,
    mitre,
    mitreTechniques,
    unreviewed,
  });
  const resp = await os.search(os.INDICES.detections, {
    size: 0,
    query: { bool: { must, must_not: reviewableDetectionMustNot() } },
    aggs: { detectors: { terms: { field: df("detector_name"), size: 500 } } },
  });
  return (resp?.aggregations?.detectors?.buckets || [])
    .map((b) => String(b.key || "").trim())
    .filter(Boolean)
    .sort();
}

/** Detections index filter for entity drill — IPs match linked hosts (same as Top Risky IPs panel). */
async function entityValueMust({ gte, entity, entityType }) {
  const ent = String(entity || "").trim();
  if (!ent) return null;
  if (entityType === "ip" || isIpLike(ent)) {
    const timeQuery = { range: { "@timestamp": { gte, lte: "now" } } };
    const hostMap = await hostsForIps(timeQuery, [ent]);
    const hosts = hostMap.get(ent) || [];
    const should = [term(df, "entity_value", ent)];
    if (hosts.length) should.push(terms(df, "entity_value", hosts));
    return { bool: { should, minimum_should_match: 1 } };
  }
  const base = ent.split(/[/\\]/).pop() || ent;
  const should = [term(df, "entity_value", ent), term(df, "entity_value", base)];
  const looksLikeProcess = /[/\\]/.test(ent) || /\.(exe|dll|bin|scr)$/i.test(String(base));
  if (looksLikeProcess && String(base).length >= 4) {
    const escaped = String(base).replace(/[?*\\]/g, "\\$&");
    should.push({ wildcard: { [df("entity_value")]: `*${escaped}` } });
  }
  return { bool: { should, minimum_should_match: 1 } };
}

async function buildAlertMustAsync(params) {
  const { entity, entityType, gte, ...rest } = params;
  const must = buildAlertMust({ ...rest, gte, entity: undefined });
  const entMust = await entityValueMust({ gte, entity, entityType });
  if (entMust) must.push(entMust);
  return must;
}

function buildAlertMust({
  gte,
  since,
  module,
  kpiKey,
  entity,
  detector,
  detectorExact,
  severity,
  severities,
  mitre,
  mitreTechniques,
  unreviewed,
}) {
  const must = [{ range: { "@timestamp": { gte, lte: "now" } } }];
  if (since) {
    const iso = new Date(since).toISOString();
    if (Number.isFinite(Date.parse(iso))) {
      must.push({
        bool: {
          should: [
            { range: { event_time: { gt: iso, lte: "now" } } },
            {
              bool: {
                must: [{ range: { "@timestamp": { gt: iso, lte: "now" } } }],
                must_not: [{ exists: { field: "event_time" } }],
              },
            },
          ],
          minimum_should_match: 1,
        },
      });
    }
  }
  const sevList = Array.isArray(severities)
    ? severities.map((s) => String(s).toLowerCase()).filter(Boolean)
    : [];
  if (module) must.push(term(df, "module", module));
  if (kpiKey === "unusualUsers") {
    must.push(term(df, "entity_type", "user"));
    if (!sevList.length && !severity) {
      must.push(terms(df, "severity", ["high", "critical"]));
    }
  }
  if (detector) {
    const d = String(detector).trim();
    if (d === "privilege") {
      must.push(privilegeEscalationMust());
    } else if (detectorExact) {
      must.push(term(df, "detector_name", d));
    } else if (d) {
      must.push({
        wildcard: { [df("detector_name")]: d.includes("*") ? d : `*${d}*` },
      });
    }
  }
  const severityClause = severityMustClause(severity, sevList);
  if (severityClause) must.push(severityClause);
  const techIds = Array.isArray(mitreTechniques)
    ? mitreTechniques
    : mitreTechniques
      ? String(mitreTechniques)
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
  const mitreClause = buildMitreMustClause(mitre, techIds);
  if (mitreClause) must.push(mitreClause);
  if (String(unreviewed) === "true") {
    must.push({
      bool: {
        must_not: [{ exists: { field: "analyst_action" } }],
      },
    });
  }

  return must;
}

async function getAlert(id, { range = "24h" } = {}) {
  if (String(id).startsWith("incident-evidence|")) {
    const [, incidentId, encodedName] = String(id).split("|");
    const name = decodeURIComponent(encodedName || "");
    const detail = await getIncident(incidentId, { range });
    const item = (detail.breakdown?.detectorsByModule || [])
      .flatMap((g) => g.detectors)
      .find((d) => d.name === name);
    const incDoc = await resolveIncidentDoc(incidentId);
    const incEvidence = incDoc?.prev?.evidence;
    const raw = Array.isArray(incEvidence)
      ? incEvidence.find((e) => e.detector_name === name)
      : incEvidence && typeof incEvidence === "object" && incEvidence.detector_name === name
        ? incEvidence
        : null;
    const det = {
      id,
      module: raw?.module || "",
      detector_name: name,
      entity_type: detail.entity_type,
      entity_value: detail.entity_value,
      severity: raw?.risk_level || detail.severity,
      score: raw?.risk_score ?? item?.score,
      confidence_score: raw?.confidence_score,
      reason: raw?.reason,
      explanation: raw?.explanation,
      event_time: raw?.event_time,
      "@timestamp": raw?.event_time,
    };
    return finishAlertDetail({
      id,
      detection: det,
      summary: buildSummary(det),
      similarReviews: [],
      incidentId: detail.incident_id,
      category: MODULE_BY_ID[det.module]?.category || det.module,
      origins: detail.origins,
      howFired: explainHowFired(det),
      whatRan: detail.whatRan || null,
      self_baseline_consistent: false,
      risk_applied: true,
    });
  }
  if (String(id).startsWith("peer-outlier|")) {
    const [, groupId, encodedName] = String(id).split("|");
    const name = decodeURIComponent(encodedName || "");
    const group = await getPeerGroup(groupId, { range });
    const member = group.members.find((m) => m.name === name && m.isOutlier);
    if (!member) {
      const err = new Error("Peer outlier not found");
      err.statusCode = 404;
      throw err;
    }
    const row = buildPeerOutlierAlert(group, member);
    const detection = {
      id: row.id,
      "@timestamp": row.time,
      event_time: row.time,
      module: row.module,
      detector_name: row.detector_name,
      detector_category: "peer_deviation",
      entity_type: row.entity_type,
      entity_value: row.entity_value,
      severity: row.severity,
      score: row.score,
      risk_score: row.score,
      confidence_score: row.confidence_score,
      reason: row.summary,
      evidence: {
        peer_group_id: group.id,
        group_label: group.label,
        peer_group_score: group.score,
        calculated_peer_score: row.score,
        outlier: true,
        deviations: row.peerComparison?.deviations || member.deviations || [],
      },
    };
    return finishAlertDetail({
      id: row.id,
      summary: row.summary,
      category: row.category,
      incidentId: null,
      similarReviews: [],
      detection,
      origins: null,
      howFired: row.howFired,
      whatRan: null,
      peerComparison: row.peerComparison,
      self_baseline_consistent: false,
      risk_applied: false,
    });
  }
  let doc = await os.getDoc(os.INDICES.detections, id);
  if (!doc?.found) {
    let riskDoc = await os.getDoc(os.INDICES.risk, id);
    // List rows often use source_detection_id as id; risk _id differs.
    if (!riskDoc?.found) {
      const bySrc = await os.search(os.INDICES.risk, {
        size: 1,
        query: { term: { source_detection_id: id } },
        sort: [{ risk_score: "desc" }, { "@timestamp": "desc" }],
        _source: true,
      });
      const hit = bySrc?.hits?.hits?.[0];
      if (hit) riskDoc = { found: true, _id: hit._id, _source: hit._source };
    }
    const src = riskDoc?._source?.source_detection_id;
    if (src) doc = await os.getDoc(os.INDICES.detections, src);
    if (!doc?.found && riskDoc?.found) {
      const r = { id: riskDoc._id, ...(riskDoc._source || {}) };
      const det = {
        id: r.source_detection_id || r.id,
        ...r,
        severity: r.risk_level,
        score: r.risk_score,
        risk_applied: true,
      };
      const origins = await lookupOrigins(det.entity_type, det.entity_value, {
        range,
        center: det.event_time || det["@timestamp"],
        first: det.event_time || det["@timestamp"],
        last: det["@timestamp"] || det.event_time,
      });
      const howFired = enrichHowFired(det, origins);
      return finishAlertDetail({
        id: det.id,
        detection: det,
        summary: buildSummary(det),
        similarReviews: [],
        incidentId: null,
        category: MODULE_BY_ID[det.module]?.category || det.module,
        origins,
        howFired,
        whatRan: howFired.activity || null,
        self_baseline_consistent: Boolean(det.self_baseline_consistent),
        risk_applied: true,
      });
    }
  }
  if (!doc?.found) {
    const resolved = await resolveIncidentDoc(id);
    if (resolved) {
      const inc = mapSourceToIncidentShape({ id: resolved.docId, ...resolved.prev });
      const linked = await listIncidentAlerts(inc, { limit: 1 });
      const fallbackId = linked[0]?.id || alertsFromIncidentEvidence(inc)[0]?.id;
      if (fallbackId && fallbackId !== id) {
        return getAlert(fallbackId, { range });
      }
    }
    const err = new Error("Detection not found");
    err.statusCode = 404;
    throw err;
  }
  const raw = { id: doc._id, ...(doc._source || {}) };
  const riskById = await loadRiskForDetections([raw]);
  const det = applyRisk(raw, riskById.get(raw.id));
  const summary = buildSummary(det);

  const similar = await os.search(os.INDICES.reviews, {
    size: 8,
    query: {
      bool: {
        should: [
          { term: { detector_name: det.detector_name || "" } },
          {
            bool: {
              must: [
                { term: { entity_type: det.entity_type || "" } },
                { term: { entity_value: det.entity_value || "" } },
              ],
            },
          },
        ],
        minimum_should_match: 1,
      },
    },
    sort: [{ "@timestamp": "desc" }],
    _source: ["verdict", "detector_name", "entity_value", "note", "@timestamp", "summary"],
  });

  let incidentId = null;
  try {
    const inc = await os.search(os.INDICES.incidents, {
      size: 1,
      query: liveIncidentBoardQuery(
        term(inf, "entity_value", det.entity_value || ""),
        term(inf, "entity_type", det.entity_type || "")
      ),
      sort: [{ incident_score: "desc" }, { first_seen: "desc" }],
      _source: ["incident_id", "severity", "title", "status", "analyst_action"],
    });
    const hit = os.sourceHits(inc)[0];
    incidentId = hit?.incident_id || hit?.id || null;
  } catch {
    incidentId = null;
  }

  const sourceIds = det.source_id ? [String(det.source_id)] : [];
  const origins = await lookupOrigins(det.entity_type, det.entity_value, {
    range,
    center: det.event_time || det["@timestamp"],
    first: det.event_time || det["@timestamp"],
    last: det["@timestamp"] || det.event_time,
    sourceIds,
  });
  const howFired = enrichHowFired(det, origins);
  return finishAlertDetail({
    id: det.id,
    detection: det,
    summary,
    similarReviews: os.sourceHits(similar),
    incidentId,
    category: MODULE_BY_ID[det.module]?.category || det.module,
    origins,
    howFired,
    whatRan: howFired.activity || null,
    self_baseline_consistent: Boolean(det.self_baseline_consistent),
    risk_applied: Boolean(det.risk_applied),
  });
}

async function submitReview(id, { verdict, note, suppress, incident_id } = {}, { reviewer } = {}) {
  const v = String(verdict || "").toLowerCase().trim();
  if (!ALLOWED_VERDICTS.has(v)) {
    const err = new Error(`Invalid verdict. Use: ${[...ALLOWED_VERDICTS].join(", ")}`);
    err.statusCode = 400;
    throw err;
  }

  const detail = await getAlert(id);
  const det = detail.detection;
  const now = new Date().toISOString();
  const rid = reviewIdFor(id);
  const mute = muteDecision(v, suppress);
  const who = String(reviewer || REVIEWER).slice(0, 120);
  const incidentId =
    String(incident_id || detail.incidentId || "").trim() || null;
  const usage = usageProcessKeyFromDetection(det);

  const reviewDoc = {
    "@timestamp": now,
    review_id: rid,
    detection_id: id,
    incident_id: incidentId,
    module: det.module,
    detector_name: det.detector_name,
    entity_type: det.entity_type,
    entity_value: det.entity_value,
    usage_process_key: usage.usage_process_key || undefined,
    process_basename: usage.process_basename || undefined,
    user: usage.user || undefined,
    severity: det.severity,
    score: det.score,
    confidence_score: det.confidence_score,
    summary: detail.summary,
    verdict: v,
    note: note ? String(note).slice(0, 4000) : "",
    suppress_entity: mute,
    reviewer: who,
    source: "ng_exec_dashboard",
    reviewed_at: now,
  };

  await os.indexDoc(os.INDICES.reviews, rid, reviewDoc);

  try {
    await upsertAnalystFeedbackFromReview(reviewDoc);
  } catch (err) {
    console.warn("analyst_feedback policy mirror failed", err.message || err);
  }

  const detAction =
    `Reviewed (${v}) by ${who}` +
    (det.detector_name ? ` on ${det.detector_name}` : "") +
    (reviewDoc.note ? `: ${reviewDoc.note}` : "");
  try {
    await os.updateDoc(os.INDICES.detections, id, {
      analyst_action: detAction.slice(0, 2000),
    });
  } catch {
    // Review doc is source of truth; detection patch is best-effort denormalization.
  }

  if (FP_VERDICTS.has(v)) {
    try {
      await os.removeDocFields(os.INDICES.detections, id, [
        "score_plane",
        "risk_score",
        "risk_level",
      ]);
      await os.updateDoc(os.INDICES.detections, id, { analyst_rescore_at: now });
    } catch (err) {
      console.warn("detection risk overlay clear failed", id, err.message || err);
    }
  }

  let incidentClosed = null;
  if (incidentId) {
    incidentClosed = await closeIncidentAfterReview(incidentId, {
      verdict: v,
      note: reviewDoc.note,
      reviewer: who,
      reviewedAt: now,
      detectorName: det.detector_name,
    });
  }

  if (mute && det.entity_type && det.entity_value) {
    const fp = crypto
      .createHash("sha256")
      .update(`suppress|${det.entity_type}|${det.entity_value}|${det.detector_name || "*"}`)
      .digest("hex")
      .slice(0, 32);
    const ttl = SUPPRESS_TTL_SEC;
    const expires = new Date(Date.now() + ttl * 1000).toISOString();
    await os.indexDoc(os.INDICES.suppressions, fp, {
      "@timestamp": now,
      fingerprint: fp,
      entity_type: det.entity_type,
      entity_value: det.entity_value,
      detector_name: det.detector_name || "*",
      suppress_all_detectors: false,
      reason: `analyst_${v}: ${reviewDoc.note || detail.summary}`.slice(0, 1000),
      enabled: true,
      expires_at: expires,
      ttl_sec: ttl,
    });
  }

  return {
    success: true,
    review: reviewDoc,
    dampensRisk: mute,
    suppressTtlSec: mute ? SUPPRESS_TTL_SEC : 0,
    incidentClosed,
  };
}

async function resolveIncidentDoc(incidentId) {
  const key = String(incidentId || "").trim();
  if (!key) return null;
  try {
    const got = await os.getDoc(os.INDICES.incidents, key);
    if (got?.found && got._source) {
      return { docId: got._id || key, prev: got._source };
    }
  } catch {
    /* fall through */
  }
  const resp = await os.search(os.INDICES.incidents, {
    size: 1,
    query: {
      bool: {
        should: [{ term: { incident_id: key } }, { ids: { values: [key] } }],
        minimum_should_match: 1,
      },
    },
  });
  const hit = resp?.hits?.hits?.[0];
  if (!hit) return null;
  return { docId: hit._id, prev: hit._source || {} };
}

async function fetchCorrelationForIncident(inc) {
  const cid = inc.correlation_id || inc.evidence?.correlation_id;
  if (cid) {
    const doc = await os.getDoc(os.INDICES.correlations, cid);
    if (doc?.found && doc._source) return { id: doc._id, ...doc._source };
  }
  if (!inc.entity_type || !inc.entity_value) return null;
  try {
    const resp = await os.search(os.INDICES.correlations, {
      size: 1,
      query: {
        bool: {
          must: [
            term(cf, "entity_type", inc.entity_type),
            term(cf, "entity_value", inc.entity_value),
          ],
        },
      },
      sort: [{ correlation_score: "desc" }],
      _source: [
        "correlation_id",
        "correlation_score",
        "correlation_confidence",
        "detectors",
        "modules",
        "severity",
        "evidence",
        "ensemble",
        "signal_stack",
        "first_seen",
        "last_seen",
      ],
    });
    return os.sourceHits(resp)[0] || null;
  } catch {
    return null;
  }
}

async function closeIncidentAfterReview(incidentId, { verdict, note, reviewer, reviewedAt, detectorName }) {
  const resolved = await resolveIncidentDoc(incidentId);
  if (!resolved) return null;
  const { docId, prev } = resolved;
  const key = String(incidentId || "").trim();

  const title = String(prev.title || "");
  const closedTitle = /^\[CLOSED/i.test(title)
    ? title
    : `[CLOSED] ${title.replace(/^\[(MEDIUM|HIGH|LOW|CRITICAL|INFORMATIONAL)\]\s*/i, "")}`.trim();
  const action =
    `Reviewed (${verdict}) by ${reviewer}` +
    (detectorName ? ` on ${detectorName}` : "") +
    (note ? `: ${note}` : "");

  const fpClose = FP_VERDICTS.has(String(verdict || "").toLowerCase());
  const patch = {
    analyst_action: action.slice(0, 2000),
    status: "closed",
    closed_at: reviewedAt,
    title: closedTitle.slice(0, 500),
    ...(fpClose
      ? {
          close_reason:
            verdict === "expected" ? "analyst_expected" : "common_productivity_fp",
        }
      : {}),
  };

  await os.updateDoc(os.INDICES.incidents, docId, patch);
  return {
    incident_id: prev.incident_id || key,
    id: docId,
    status: "closed",
    analyst_action: patch.analyst_action,
    title: patch.title,
  };
}

const RISK_SOURCE = [
  "source_detection_id",
  "entity_type",
  "entity_value",
  "detector_name",
  "risk_score",
  "risk_level",
  "confidence_score",
  "self_baseline_consistent",
  "score_breakdown",
  "signal_class",
];

function riskKey(et, ev, det) {
  return `${et || ""}|${ev || ""}|${det || ""}`;
}

function applyRisk(det, risk) {
  if (!risk) return det;
  const score = risk.risk_score != null ? risk.risk_score : det.score;
  const severity = risk.risk_level || det.severity;
  const confidence = risk.confidence_score != null ? risk.confidence_score : det.confidence_score;
  return {
    ...det,
    score,
    severity,
    confidence_score: confidence,
    raw_score: det.score,
    raw_severity: det.severity,
    self_baseline_consistent: Boolean(risk.self_baseline_consistent),
    score_breakdown: risk.score_breakdown || det.score_breakdown,
    signal_class: risk.signal_class || det.signal_class,
    risk_applied: true,
  };
}

async function loadRiskForDetections(dets) {
  const rows = (dets || []).filter((d) => d && d.id);
  if (!rows.length) return new Map();
  const byId = new Map();
  const byPair = new Map();
  try {
    const bySource = await os.search(os.INDICES.risk, {
      size: Math.min(rows.length, 200),
      query: { terms: { source_detection_id: rows.map((d) => d.id) } },
      sort: [{ "@timestamp": "desc" }],
      _source: RISK_SOURCE,
    });
    for (const r of os.sourceHits(bySource)) {
      if (r.source_detection_id && !byId.has(r.source_detection_id)) byId.set(r.source_detection_id, r);
      const k = riskKey(r.entity_type, r.entity_value, r.detector_name);
      if (!byPair.has(k)) byPair.set(k, r);
    }
    const missing = rows.filter((d) => !byId.has(d.id));
    if (missing.length) {
      const should = missing.map((d) => ({
        bool: {
          must: [
            { term: { entity_type: d.entity_type || "" } },
            { term: { entity_value: d.entity_value || "" } },
            { term: { detector_name: d.detector_name || "" } },
          ],
        },
      }));
      const fb = await os.search(os.INDICES.risk, {
        size: Math.min(missing.length, 100),
        query: { bool: { should, minimum_should_match: 1 } },
        sort: [{ "@timestamp": "desc" }],
        _source: RISK_SOURCE,
      });
      for (const r of os.sourceHits(fb)) {
        const k = riskKey(r.entity_type, r.entity_value, r.detector_name);
        if (!byPair.has(k)) byPair.set(k, r);
      }
    }
  } catch {
    return byId;
  }
  const out = new Map();
  for (const d of rows) {
    const hit = byId.get(d.id) || byPair.get(riskKey(d.entity_type, d.entity_value, d.detector_name));
    if (hit) out.set(d.id, hit);
  }
  return out;
}

function entityBasename(value) {
  return String(value || "")
    .split("|")
    .pop()
    .split(/[/\\]/)
    .pop() || String(value || "");
}

function processPairClauses(entityType, entityValue) {
  const parts = String(entityValue || "").split("|");
  if (String(entityType || "").toLowerCase() !== "process_pair" || parts.length < 2) return [];
  const parent = entityBasename(parts[0]).replace(/[?*]/g, "\\$&");
  const child = entityBasename(parts[1]).replace(/[?*]/g, "\\$&");
  if (!parent || !child) return [];
  return [
    { wildcard: { "process.parent_name": `*${parent}*` } },
    { wildcard: { "process.name": `*${child}*` } },
  ];
}

function parseTs(value) {
  if (!value) return null;
  const t = Date.parse(value);
  return Number.isFinite(t) ? t : null;
}

function isoTs(ms) {
  return new Date(ms).toISOString();
}

/** Bound origins to when the alert/incident actually fired, not the whole dashboard range. */
function buildOriginWindow({ first, last, center, padMs = 30 * 60 * 1000 } = {}) {
  const f = parseTs(first);
  const l = parseTs(last);
  const c = parseTs(center);
  let start = f != null ? f : c != null ? c - padMs : null;
  let end = l != null ? l : c != null ? c + padMs : null;
  if (start == null && end == null) return null;
  if (start == null) start = end - padMs;
  if (end == null) end = start + padMs;
  const edge = Math.min(padMs, 15 * 60 * 1000);
  start -= edge;
  end += edge;
  if (end < start) {
    const tmp = start;
    start = end;
    end = tmp;
  }
  const now = Date.now();
  if (end > now + 60_000) end = now;
  return { gte: isoTs(start), lte: isoTs(end) };
}

function entityShouldClauses(entityType, entityValue) {
  const ev = String(entityValue || "").trim();
  const et = String(entityType || "").toLowerCase();
  const should = [];
  const addProcess = (path) => {
    const p = String(path || "").trim();
    if (!p) return;
    should.push({ term: { "process.name": p } });
    const base = entityBasename(p);
    if (base && base.length >= 4) {
      const escaped = base.replace(/[?*]/g, "\\$&");
      should.push({ wildcard: { "process.name": `*${escaped}` } });
    }
  };
  if (et === "process_pair" || ev.includes("|")) {
    for (const part of ev.split("|")) addProcess(part);
  } else if (et === "process" || /\.(exe|dll|bin)$/i.test(entityBasename(ev)) || ev.includes("\\")) {
    addProcess(ev);
  } else if (et === "user" || et === "user_domain") {
    should.push({ term: { "user.name": ev } });
  } else if (et === "host" || et === "host_ip") {
    should.push({ term: { "host.name": ev } });
    if (isIpLike(ev)) should.push({ term: { "host.ip": ev } });
  } else if (et.includes("ip") || /^\d{1,3}(\.\d{1,3}){3}$/.test(ev)) {
    should.push({ term: { "source.ip": ev } });
    should.push({ term: { "host.ip": ev } });
  } else {
    should.push({ term: { "user.name": ev } });
    should.push({ term: { "host.name": ev } });
    addProcess(ev);
  }
  return should;
}

function emptyOrigins(extra = {}) {
  return {
    hosts: [],
    users: [],
    ips: [],
    hostUsers: [],
    eventCodes: [],
    processes: [],
    events: 0,
    samples: [],
    primary: null,
    firstLogAt: null,
    lastLogAt: null,
    discoverUrl: null,
    ...extra,
  };
}

function buildDiscoverLogUrl({ host, user, from, to, entityValue, entityType }) {
  if (!SIEM_DISCOVER_URL) return null;
  const parts = [];
  if (host) parts.push(`host.name:"${host}"`);
  if (user) parts.push(`user.name:"${user}"`);
  const ev = String(entityValue || "").trim();
  const et = String(entityType || "").toLowerCase();
  if (ev) {
    if (et === "process" || ev.includes("\\") || ev.includes("/")) {
      const base = entityBasename(ev);
      if (base) parts.push(`process.name:"${base}"`);
    } else if (!host && !user) {
      parts.push(ev.includes(" ") ? `"${ev}"` : ev);
    }
  }
  const search = parts.filter(Boolean).join(" AND ");
  try {
    const url = new URL(SIEM_DISCOVER_URL);
    if (search) url.searchParams.set("search", search);
    if (from) url.searchParams.set("date_from", from);
    if (to) url.searchParams.set("date_to", to);
    return url.toString();
  } catch {
    const qs = new URLSearchParams();
    if (search) qs.set("search", search);
    if (from) qs.set("date_from", from);
    if (to) qs.set("date_to", to);
    const join = SIEM_DISCOVER_URL.includes("?") ? "&" : "?";
    return `${SIEM_DISCOVER_URL}${join}${qs.toString()}`;
  }
}

function mapOriginsResponse(resp, windowMeta, entityType, entityValue) {
  const hosts = (resp.aggregations?.hosts?.buckets || []).map((b) => ({
    name: b.key,
    count: b.doc_count,
    ip: b.ip?.buckets?.[0]?.key || "",
    users: (b.users?.buckets || []).map((u) => ({ name: u.key, count: u.doc_count })),
  }));
  let hostUsers = hosts
    .filter((h) => h.name)
    .map((h) => ({
      host: h.name,
      ip: h.ip,
      count: h.count,
      users: h.users,
      logUrl: buildDiscoverLogUrl({
        host: h.name,
        from: windowMeta.windowFrom,
        to: windowMeta.windowTo,
        entityValue,
        entityType,
      }),
    }));
  let users = (resp.aggregations?.users?.buckets || []).map((b) => ({ name: b.key, count: b.doc_count }));
  let ips = (resp.aggregations?.ips?.buckets || []).map((b) => ({ ip: b.key, count: b.doc_count }));
  const eventCodes = (resp.aggregations?.by_code?.buckets || []).map((b) => ({
    code: String(b.key),
    count: b.doc_count,
  }));
  const processes = (resp.aggregations?.by_process?.buckets || []).map((b) => ({
    name: String(b.key),
    count: b.doc_count,
  }));
  const rawSamples = (resp.hits?.hits || []).map((h) => {
    const s = h._source || {};
    const evidence = s.evidence || {};
    const host =
      evidence.host_name ||
      s.host?.name ||
      s["host.name"] ||
      (String(s.entity_type || "").toLowerCase() === "host" ? s.entity_value : "") ||
      "";
    const user =
      evidence.user_name ||
      s.user?.name ||
      s["user.name"] ||
      (String(s.entity_type || "").toLowerCase() === "user" ? s.entity_value : "") ||
      "";
    const time = s["@timestamp"] || null;
    const ts = parseTs(time);
    return {
      id: h._id || null,
      time,
      host,
      ip: evidence.host_ip || evidence.source_ip || s.host?.ip || s["host.ip"] || "",
      user,
      sourceIp: evidence.source_ip || s.source?.ip || s["source.ip"] || "",
      process: evidence.process_name || s.process?.name || s["process.name"] || "",
      eventCode: s.event?.code || s["event.code"] || s.detector_name || "",
      summary: String(
        s.event?.description ||
          s["event.description"] ||
          s.process?.command_line ||
          s.title ||
          s.summary ||
          ""
      )
        .trim()
        .slice(0, 120),
      logUrl: buildDiscoverLogUrl({
        host,
        user,
        from: ts != null ? isoTs(ts - 5 * 60 * 1000) : windowMeta.windowFrom,
        to: ts != null ? isoTs(ts + 5 * 60 * 1000) : windowMeta.windowTo,
        entityValue,
        entityType,
      }),
    };
  });
  const samples = dedupeOriginSamples(rawSamples);
  if (!hostUsers.length && !users.length && !ips.length && samples.length) {
    const hostMap = new Map();
    const userMap = new Map();
    const ipMap = new Map();
    for (const sample of samples) {
      if (sample.host) {
        const host = hostMap.get(sample.host) || { name: sample.host, count: 0, ip: sample.ip || "", users: [] };
        host.count += sample.dupes || 1;
        if (sample.ip) host.ip = sample.ip;
        if (sample.user) {
          const user = host.users.find((item) => item.name === sample.user);
          if (user) user.count += sample.dupes || 1;
          else host.users.push({ name: sample.user, count: sample.dupes || 1 });
        }
        hostMap.set(sample.host, host);
      }
      if (sample.user) {
        const user = userMap.get(sample.user) || { name: sample.user, count: 0 };
        user.count += sample.dupes || 1;
        userMap.set(sample.user, user);
      }
      const ip = sample.sourceIp || sample.ip;
      if (ip) {
        const item = ipMap.get(ip) || { ip, count: 0 };
        item.count += sample.dupes || 1;
        ipMap.set(ip, item);
      }
    }
    hosts.push(...hostMap.values());
    users = [...userMap.values()];
    ips = [...ipMap.values()];
    hostUsers = hosts
      .filter((h) => h.name)
      .map((h) => ({
        host: h.name,
        ip: h.ip,
        count: h.count,
        users: h.users,
        logUrl: buildDiscoverLogUrl({
          host: h.name,
          from: windowMeta.windowFrom,
          to: windowMeta.windowTo,
          entityValue,
          entityType,
        }),
      }));
  }
  const firstLogAt = resp.aggregations?.first_log?.value_as_string || samples[0]?.time || null;
  const lastLogAt = resp.aggregations?.last_log?.value_as_string || samples[samples.length - 1]?.time || null;
  const topHost = hostUsers[0];
  const topUser = topHost?.users?.[0] || users[0];
  const primary =
    topHost || topUser
      ? {
          host: topHost?.host || "",
          ip: topHost?.ip || "",
          user: topUser?.name || "",
          events: topHost?.count || topUser?.count || 0,
          firstLogAt,
          lastLogAt,
          logUrl: buildDiscoverLogUrl({
            host: topHost?.host,
            user: topUser?.name,
            from: windowMeta.windowFrom,
            to: windowMeta.windowTo,
            entityValue,
            entityType,
          }),
        }
      : null;
  return {
    events: os.hitsTotal(resp),
    hosts,
    users,
    ips,
    hostUsers,
    eventCodes,
    processes,
    samples,
    primary,
    firstLogAt,
    lastLogAt,
    discoverUrl: buildDiscoverLogUrl({
      from: windowMeta.windowFrom,
      to: windowMeta.windowTo,
      entityValue,
      entityType,
    }),
    ...windowMeta,
  };
}

function dedupeOriginSamples(samples) {
  const map = new Map();
  for (const s of samples) {
    const key = [
      String(s.time || "").slice(0, 19),
      s.host,
      s.user,
      s.eventCode,
      s.process,
      s.summary,
    ].join("|");
    const prev = map.get(key);
    if (prev) prev.dupes = (prev.dupes || 1) + 1;
    else map.set(key, { ...s, dupes: 1 });
  }
  return [...map.values()].sort((a, b) => (parseTs(a.time) || 0) - (parseTs(b.time) || 0));
}

const FEATURE_ORIGIN_SOURCE = [
  "@timestamp",
  "source_type",
  "host",
  "user",
  "source",
  "destination",
  "process",
  "event",
  "authentication",
];

function emptyFeatureSearch() {
  return { hits: { total: 0, hits: [] }, aggregations: {} };
}

/** Raw log drill-down — `tbsiem-features-v8` (§6.2 / §7). */
async function searchFeatureOrigins(
  entityType,
  entityValue,
  gte,
  lte,
  { size = 12, light = false, sourceIds = [] } = {}
) {
  const timeRange = { range: { "@timestamp": { gte, lte } } };
  let query;
  const ids = (sourceIds || []).map((x) => String(x).trim()).filter(Boolean);
  if (ids.length) {
    query = { bool: { must: [timeRange, { ids: { values: ids.slice(0, 100) } }] } };
  } else {
    query = featureBoolQuery(entityType, entityValue, timeRange);
    if (!query) return emptyFeatureSearch();
  }
  const body = {
    size,
    track_total_hits: true,
    timeout: light ? "3s" : "4s",
    sort: [{ "@timestamp": "desc" }],
    query,
    _source: FEATURE_ORIGIN_SOURCE,
  };
  if (!light) {
    body.aggs = {
      hosts: {
        terms: { field: "host.name", size: 10 },
        aggs: {
          ip: { terms: { field: "host.ip", size: 1 } },
          users: { terms: { field: "user.name", size: 6 } },
        },
      },
      users: { terms: { field: "user.name", size: 10 } },
      ips: { terms: { field: "source.ip", size: 10 } },
      by_code: { terms: { field: "event.code", size: 12 } },
      by_process: { terms: { field: "process.name", size: 12 } },
      first_log: { min: { field: "@timestamp" } },
      last_log: { max: { field: "@timestamp" } },
    };
  }
  return os.search(os.INDICES.features, body);
}

async function lookupOrigins(
  entityType,
  entityValue,
  { range = "24h", first, last, center, sampleSize = 12, sourceIds = [] } = {}
) {
  const ev = String(entityValue || "").trim();
  if (!ev) return emptyOrigins();

  const tight = buildOriginWindow({ first, last, center, padMs: 45 * 60 * 1000 });
  const fallbackGte = rangeToGte(range);
  const fallbackLte = "now";
  const size = Math.min(Math.max(Number(sampleSize) || 12, 4), 40);

  try {
    if (tight) {
      const resp = await searchFeatureOrigins(entityType, entityValue, tight.gte, tight.lte, {
        size,
        light: false,
        sourceIds,
      });
      if (os.hitsTotal(resp) > 0) {
        return mapOriginsResponse(
          resp,
          {
            windowFrom: tight.gte,
            windowTo: tight.lte,
            windowLabel: "at fire time",
            widened: false,
          },
          entityType,
          entityValue
        );
      }
      const wide = buildOriginWindow({ first, last, center, padMs: 6 * 60 * 60 * 1000 });
      if (wide) {
        const wideResp = await searchFeatureOrigins(entityType, entityValue, wide.gte, wide.lte, {
          size,
          light: false,
          sourceIds,
        });
        if (os.hitsTotal(wideResp) > 0) {
          return mapOriginsResponse(
            wideResp,
            {
              windowFrom: wide.gte,
              windowTo: wide.lte,
              windowLabel: "near fire time (±6h)",
              widened: true,
            },
            entityType,
            entityValue
          );
        }
      }
    }
    // Full dashboard window: never run heavy terms aggs (can be multi-second on busy hosts).
    const resp = await searchFeatureOrigins(entityType, entityValue, fallbackGte, fallbackLte, {
      size,
      light: true,
      sourceIds,
    });
    return mapOriginsResponse(
      resp,
      {
        windowFrom: fallbackGte,
        windowTo: new Date().toISOString(),
        windowLabel: `dashboard range (${range})`,
        widened: true,
      },
      entityType,
      entityValue
    );
  } catch {
    return emptyOrigins({
      windowFrom: tight?.gte || fallbackGte,
      windowTo: tight?.lte || null,
      windowLabel: "unavailable",
      widened: false,
    });
  }
}

/** Fast origins for entity drawers — samples only + buckets already fetched by the caller. */
function originsFromFeatAndSamples(featResp, sampleResp, { kind, name, range, gte }) {
  const windowFrom = gte;
  const windowTo = new Date().toISOString();
  const windowMeta = {
    windowFrom,
    windowTo,
    windowLabel: `dashboard range (${range})`,
    widened: true,
  };
  const users = (featResp.aggregations?.users?.buckets || []).map((b) => ({
        name: b.key,
        count: b.doc_count,
  }));
  const hostBuckets = featResp.aggregations?.hosts?.buckets || [];
  const hosts =
    hostBuckets.length > 0
      ? hostBuckets.map((b) => ({
          name: b.key,
          count: b.doc_count,
          ip: kind === "ip" ? name : b.ip?.buckets?.[0]?.key || "",
          users: (b.users?.buckets || []).map((u) => ({ name: u.key, count: u.doc_count })),
        }))
      : kind === "host"
        ? [
            {
              name,
              count: os.hitsTotal(featResp),
              ip: featResp.aggregations?.ip?.buckets?.[0]?.key || (isIpLike(name) ? name : ""),
              users: users.slice(0, 8),
            },
          ].filter((h) => h.name)
        : [];
  const hostUsers = hosts
    .filter((h) => h.name)
    .map((h) => ({
      host: h.name,
      ip: h.ip || "",
      count: h.count,
      users: h.users || [],
      logUrl: buildDiscoverLogUrl({
        host: h.name,
        from: windowFrom,
        to: windowTo,
        entityValue: name,
        entityType: kind,
      }),
    }));
  const mapped = mapOriginsResponse(
    sampleResp || { hits: { hits: [], total: 0 }, aggregations: {} },
    windowMeta,
    kind,
    name
  );
  const samples = mapped.samples || [];
  // Derive cheap rolls from samples when we skipped full-window aggs.
  const ipCounts = new Map();
  const procCounts = new Map();
  for (const s of samples) {
    if (s.sourceIp) ipCounts.set(s.sourceIp, (ipCounts.get(s.sourceIp) || 0) + (s.dupes || 1));
    if (s.process) procCounts.set(s.process, (procCounts.get(s.process) || 0) + (s.dupes || 1));
  }
  const ips = [...ipCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([ip, count]) => ({ ip, count }));
  const processes = [...procCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([pname, count]) => ({ name: pname, count }));
  const firstLogAt = samples.length
    ? samples.reduce((min, s) => (!min || (s.time && s.time < min) ? s.time : min), null)
    : null;
  const lastLogAt = samples.length
    ? samples.reduce((max, s) => (!max || (s.time && s.time > max) ? s.time : max), null)
    : null;
  const topHost = hostUsers[0];
  const topUser = topHost?.users?.[0] || users[0];
  return {
    ...emptyOrigins(windowMeta),
    events: os.hitsTotal(featResp) || os.hitsTotal(sampleResp),
    hosts,
    users,
    ips,
    hostUsers,
    eventCodes: [],
    processes,
    samples,
    primary:
      topHost || topUser
        ? {
            host: topHost?.host || (kind === "host" ? name : ""),
            ip: topHost?.ip || (kind === "ip" ? name : ""),
            user: topUser?.name || "",
            events: topHost?.count || topUser?.count || 0,
            firstLogAt,
            lastLogAt,
            logUrl: buildDiscoverLogUrl({
              host: topHost?.host,
              user: topUser?.name,
              from: windowFrom,
              to: windowTo,
              entityValue: name,
              entityType: kind,
            }),
          }
        : null,
    firstLogAt,
    lastLogAt,
    discoverUrl: buildDiscoverLogUrl({
      from: windowFrom,
      to: windowTo,
      entityValue: name,
      entityType: kind,
    }),
    windowFrom,
    windowTo,
    windowLabel: windowMeta.windowLabel,
    widened: true,
  };
}

function alertsFromIncidentEvidence(inc) {
  const seen = new Set();
  const rows = [];
  for (const item of inc.evidence || []) {
    const name = String(item.detector_name || "").trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    const det = {
      id: `incident-evidence|${inc.incident_id || inc.id}|${encodeURIComponent(name)}`,
      module: item.module,
      detector_name: name,
      entity_type: inc.entity_type,
      entity_value: inc.entity_value,
      severity: item.risk_level || inc.severity,
      score: item.risk_score,
      confidence_score: item.confidence_score,
      reason: item.reason,
      explanation: item.explanation,
      event_time: item.event_time,
      "@timestamp": item.event_time,
    };
    rows.push({
      id: det.id,
      time: det.event_time || null,
      module: det.module,
      category: MODULE_BY_ID[det.module]?.category || det.module,
      detector_name: det.detector_name,
      entity_type: det.entity_type,
      entity_value: det.entity_value,
      severity: det.severity,
      score: det.score,
      confidence_score: det.confidence_score,
      title: alertTitle(det),
      summary: buildSummary(det),
      howFired: explainHowFired(det),
      kpiMatch: true,
    });
  }
  return rows;
}

async function listIncidentAlerts(inc, { limit = 60 } = {}) {
  const entity = String(inc.entity_value || "").trim();
  const gte = inc.first_seen || inc["@timestamp"];
  const lte = inc.last_seen || inc["@timestamp"];
  if (!entity || !gte || !lte) return [];
  const detectors = (inc.detectors || []).filter(Boolean);
  const must = [
    { range: { "@timestamp": { gte, lte } } },
    {
      bool: {
        should: [{ term: { [df("entity_value")]: entity } }],
        minimum_should_match: 1,
      },
    },
  ];
  if (detectors.length) must.push({ terms: { [df("detector_name")]: detectors } });
  const resp = await os.search(os.INDICES.detections, {
    size: Math.min(Number(limit) || 60, 100),
    query: { bool: { must } },
    sort: [{ "@timestamp": "desc" }],
    _source: [
      "event_time",
      "@timestamp",
      "module",
      "detector_name",
      "detector_category",
      "entity_type",
      "entity_value",
      "severity",
      "score",
      "confidence_score",
      "reason",
      "explanation",
      "evidence",
      "analyst_action",
    ],
  });
  const riskById = await loadRiskForDetections(os.sourceHits(resp));
  return os.sourceHits(resp).map((raw) => {
    const d = applyRisk(raw, riskById.get(raw.id));
    return {
      id: d.id,
      time: d.event_time || d["@timestamp"],
      module: d.module,
      category: MODULE_BY_ID[d.module]?.category || d.module,
      detector_name: d.detector_name,
      entity_type: d.entity_type,
      entity_value: d.entity_value,
      severity: d.severity,
      score: d.score,
      confidence_score: d.confidence_score,
      title: alertTitle(d),
      summary: buildSummary(d),
      howFired: explainHowFired(d),
      kpiMatch: true,
    };
  });
}

async function fetchEntityRisk(entityType, entityValue) {
  if (!entityType || !entityValue) return null;
  const resp = await os.search(os.INDICES.entityRisk, {
    size: 1,
    sort: [{ risk_score: "desc" }],
    query: {
      bool: {
        must: [term(ef, "entity_type", entityType), term(ef, "entity_value", entityValue)],
      },
    },
    _source: ["risk_score", "risk_level", "entity_class", "detectors_triggered", "modules"],
  });
  return os.sourceHits(resp)[0] || null;
}

async function getIncident(id, { range = "24h" } = {}) {
  const resolved = await resolveIncidentDoc(id);
  if (!resolved) {
    const err = new Error("Incident not found");
    err.statusCode = 404;
    throw err;
  }
  const inc = mapSourceToIncidentShape({ id: resolved.docId, ...resolved.prev });
  const timelineIds = Array.isArray(inc.timeline)
    ? inc.timeline.map((t) => t?.source_id || t?.feature_id || t?.id).filter(Boolean)
    : [];
  const [origins, entityRisk, detAlerts, correlation] = await Promise.all([
    lookupOrigins(inc.entity_type, inc.entity_value, {
      range,
      first: inc.first_seen || inc["@timestamp"],
      last: inc.last_seen || inc["@timestamp"],
      center: inc.first_seen || inc["@timestamp"],
      sampleSize: 20,
      sourceIds: timelineIds,
    }),
    fetchEntityRisk(inc.entity_type, inc.entity_value),
    listIncidentAlerts(inc, { limit: 80 }),
    fetchCorrelationForIncident(inc),
  ]);
  if (correlation) {
    inc.correlation_score = inc.correlation_score ?? correlation.correlation_score;
    inc.correlation_confidence =
      inc.correlation_confidence ?? correlation.correlation_confidence;
    inc.correlation_id = inc.correlation_id || correlation.correlation_id || correlation.id;
  }
  const alerts = detAlerts.length ? detAlerts : alertsFromIncidentEvidence(inc);
  const whatRan = describeWhatRan(origins);
  const breakdown = buildIncidentBreakdown(inc, { origins, entityRisk, alerts });
  return {
    id: inc.id,
    incident_id: inc.incident_id || inc.id,
    title: inc.title || "",
    severity: inc.severity || "",
    status: inc.status || "",
    analyst_action: inc.analyst_action || "",
    disposition_reason: inc.disposition_reason || "",
    score: incidentScore(inc.calculated_score ?? inc.incident_score),
    correlation_score: inc.correlation_score ?? null,
    correlation_confidence: inc.correlation_confidence ?? null,
    correlation_id: inc.correlation_id || null,
    correlation,
    entity_type: inc.entity_type || "",
    entity_value: inc.entity_value || "",
    modules: inc.modules || [],
    detectors: inc.detectors || [],
    reason: inc.reason || "",
    explanation: explainIncident(inc),
    formed: explainIncident(inc),
    takeaways: incidentTakeaways(inc, origins),
    whatRan,
    timestamp: inc.first_seen || inc["@timestamp"] || null,
    first_seen: inc.first_seen || null,
    last_seen: inc.last_seen || null,
    closed_at: inc.closed_at || null,
    origins,
    breakdown,
    alerts,
  };
}

async function buildEntityContext(kind, value, { range = "24h" } = {}) {
  const name = String(value || "").trim();
  if (!name) {
    const err = new Error("entity value required");
    err.statusCode = 400;
    throw err;
  }
  const gte = rangeToGte(range);
  const timeQuery = { range: { "@timestamp": { gte, lte: "now" } } };
  const originType = kind === "ip" ? "source_ip" : kind === "user" ? "user" : "host";

  let erMust;
  if (kind === "user") {
    erMust = [term(ef, "entity_type", "user"), term(ef, "entity_value", name)];
  } else if (kind === "ip") {
    erMust = [
      term(ef, "entity_value", name),
      {
        bool: {
          should: [
            term(ef, "entity_type", "source_ip"),
            term(ef, "entity_type", "destination_ip"),
            term(ef, "entity_type", "host_ip"),
            term(ef, "entity_type", "ip"),
          ],
          minimum_should_match: 1,
        },
      },
    ];
  } else {
    erMust = [term(ef, "entity_type", "host"), term(ef, "entity_value", name)];
  }

  const entityType = kind === "ip" ? "source_ip" : kind === "user" ? "user" : "host";
  const featureQuery = featureBoolQuery(entityType, name, timeQuery);
  const [alerts, featResp, detSummary, erResp, sampleResp] = await Promise.all([
    listAlerts({ entity: name, range, limit: 20 }).then((r) => r.items),
    featureQuery
      ? os.search(os.INDICES.features, {
          size: 0,
          track_total_hits: true,
          timeout: "3s",
          query: featureQuery,
          aggs: {
            hosts: {
              terms: { field: "host.name", size: 10 },
              aggs: {
                ip: { terms: { field: "host.ip", size: 1 } },
                users: { terms: { field: "user.name", size: 6 } },
              },
            },
            users: { terms: { field: "user.name", size: 10 } },
            ips: { terms: { field: "source.ip", size: 10 } },
          },
        })
      : Promise.resolve({ hits: { total: 0 }, aggregations: {} }),
    hostDetectionSummary(timeQuery, [name]),
    os.search(os.INDICES.entityRisk, {
      size: 1,
      query: { bool: { must: erMust } },
      _source: ["risk_score", "risk_level", "detectors_triggered", "entity_class"],
    }),
    featureQuery
      ? searchFeatureOrigins(entityType, name, gte, "now", { size: 8, light: true })
      : Promise.resolve(emptyFeatureSearch()),
  ]);

  const origins = originsFromFeatAndSamples(featResp, sampleResp, {
    kind: originType === "source_ip" ? "ip" : kind,
    name,
    range,
    gte,
  });

  const erHit = os.sourceHits(erResp)[0];
  let summary = detSummary.get(name) || { score: 0, level: "informational", signals: [] };
  // Prefer live detections. Do not invent detector names from stale entity-risk alone.
  if (!summary.signals.length && erHit?.detectors_triggered?.length && alerts.length) {
    summary = {
      ...summary,
      signals: erHit.detectors_triggered.slice(0, 5),
      level: summary.level || erHit.risk_level || summary.level,
    };
  }
  if (!summary.signals.length) {
    const weekSummary = await hostDetectionSummary(
      { range: { "@timestamp": { gte: rangeToGte("7d"), lte: "now" } } },
      [name]
    );
    const week = weekSummary.get(name);
    if (week?.signals?.length) summary = week;
  }

  const featCount = os.hitsTotal(featResp);

  const users =
    kind === "host" || kind === "ip"
      ? (featResp.aggregations?.users?.buckets || origins?.users || []).map((u) => ({
          name: u.key || u.name,
          count: u.doc_count || u.count || 0,
        }))
      : [];
  const hosts =
    kind === "user" || kind === "ip"
      ? (featResp.aggregations?.hosts?.buckets || []).map((h) => ({
          name: h.key,
          count: h.doc_count || 0,
          ip: kind === "ip" ? name : "",
        }))
      : [];
  const department =
    kind === "user" ? featResp.aggregations?.dept?.buckets?.[0]?.key || "" : "";
  const ip =
    kind === "ip"
      ? name
      : origins?.primary?.ip || featResp.aggregations?.ip?.buckets?.[0]?.key || (isIpLike(name) ? name : "");

  const byDetector = new Map();
  for (const a of alerts) {
    const det = String(a.detector_name || "").trim();
    if (!det || byDetector.has(det)) continue;
    byDetector.set(det, {
      name: det,
      score: a.score,
      severity: a.severity,
      reason: a.howFired?.lines?.[0] || a.summary || "",
      detail: (a.howFired?.lines || []).slice(1, 3),
      alertId: a.id,
    });
  }

  const signals = summary.signals.length
    ? summary.signals.map((det) => {
        const fromAlert = byDetector.get(det);
        if (fromAlert) return fromAlert;
        return {
          name: det,
          score: null,
          reason: alerts.length
            ? "Detector fired for this entity (see related alerts below)."
            : "Detector fired in this window (alert list may still be loading).",
          detail: [],
        };
      })
    : [...byDetector.values()].slice(0, 5);

  const liveScore = Math.max(
    summary.score || 0,
    ...alerts.map((a) => Number(a.score) || 0),
    0
  );
  const erScore = Number(erHit?.risk_score) || 0;
  const hasLive = signals.length || alerts.length;
  // Match dashboard panels: entity-risk is display truth; detection max pins ~74.5 for many users.
  const score =
    erScore > 0
      ? Math.round(erScore * 10) / 10
      : hasLive
        ? Math.round(liveScore * 10) / 10
        : 0;
  const level =
    (erScore > 0 ? erHit?.risk_level : null) ||
    (hasLive ? summary.level : null) ||
    riskLevelFromScore(score);

  return {
    entityType: kind,
    label: name,
    hostname: kind === "host" ? name : "",
    ip,
    department,
    score,
    level,
    category: erHit?.entity_class || (origins?.primary?.user ? "workstation" : ""),
    signals: signals.map((s) => s.name),
    signalDetails: signals,
    users,
    hosts,
    eventCount: Math.max(Number(origins?.events) || 0, featCount),
    origins,
    alerts: alerts.slice(0, 10),
    proof: signals.map((s) => `${s.name}: ${s.reason}`).filter(Boolean),
  };
}

async function getHostContext(hostname, opts) {
  return buildEntityContext("host", hostname, opts);
}

async function getUserContext(username, opts) {
  return buildEntityContext("user", username, opts);
}

async function getIpContext(ip, opts) {
  return buildEntityContext("ip", ip, opts);
}

function isIpLike(value) {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(String(value || "").trim());
}

async function listReviews({ module, limit = 50 } = {}) {
  const must = [];
  if (module) must.push({ term: { module } });
  const resp = await os.search(os.INDICES.reviews, {
    size: Math.min(Number(limit) || 50, 200),
    query: must.length ? { bool: { must } } : { match_all: {} },
    sort: [{ "@timestamp": "desc" }],
  });
  return os.sourceHits(resp);
}

/** Absolute-time alert list for heatmap / trend drill-down. */
async function listAlertsInWindow({ from, to, limit = 50, page = 1, heatmapDay, heatmapHour, range = "7d" } = {}) {
  const { limit: lim, from: skip } = parsePagination({ page, limit });
  let timeClause;
  if (heatmapDay != null && heatmapHour != null) {
    const dayIdx = Number(heatmapDay);
    const hour = Number(heatmapHour);
    const windows = heatmapCellWindows(dayIdx, hour, range);
    if (!windows.length) return listResult([]);
    timeClause = {
      bool: {
        should: windows.map((w) => ({
          range: { "@timestamp": { gte: w.from, lte: w.to } },
        })),
        minimum_should_match: 1,
      },
    };
  } else if (from) {
    timeClause = { range: { "@timestamp": { gte: from, lte: to || "now" } } };
  } else {
    const err = new Error("from or heatmapDay+heatmapHour is required");
    err.statusCode = 400;
    throw err;
  }
  const resp = await os.search(os.INDICES.detections, {
    from: skip,
    size: lim,
    track_total_hits: true,
    query: {
      bool: {
        must: [timeClause],
        must_not: reviewableDetectionMustNot(),
      },
    },
    sort: [{ "@timestamp": "desc" }, { score: "desc" }],
    _source: [
      "event_time",
      "@timestamp",
      "module",
      "detector_name",
      "detector_category",
      "entity_type",
      "entity_value",
      "severity",
      "score",
      "confidence_score",
      "reason",
      "explanation",
      "evidence",
      "analyst_action",
    ],
  });
  const total = os.hitsTotal(resp);
  const rows = os.sourceHits(resp).filter(isReviewableAlertEntity);
  const riskById = await loadRiskForDetections(rows);
  const items = rows.map((raw) => {
    const d = applyRisk(raw, riskById.get(raw.id));
    return {
      id: d.id,
      time: d.event_time || d["@timestamp"],
      module: d.module,
      category: MODULE_BY_ID[d.module]?.category || d.module,
      detector_name: d.detector_name,
      entity_type: d.entity_type,
      entity_value: d.entity_value,
      severity: d.severity,
      score: d.score,
      confidence_score: d.confidence_score,
      title: alertTitle(d),
      summary: buildSummary(d),
      howFired: explainHowFired(d),
      self_baseline_consistent: Boolean(d.self_baseline_consistent),
      risk_applied: Boolean(d.risk_applied),
      verdict: verdictFromDetection(d),
      reviewed: reviewedDetection(d),
    };
  });
  return listResult(items, total);
}

/** Absolute-time incident list for incident-trend drill-down. */
async function listIncidentsInWindow({ from, to, limit = 50, page = 1, status, severity } = {}) {
  if (!from) {
    const err = new Error("from is required");
    err.statusCode = 400;
    throw err;
  }
  const { limit: lim, from: skip } = parsePagination({ page, limit });
  const lte = to || "now";
  const windowQ = {
    bool: {
      should: [
        { range: { "@timestamp": { gte: from, lte } } },
        { range: { first_seen: { gte: from, lte } } },
        { range: { last_seen: { gte: from, lte } } },
      ],
      minimum_should_match: 1,
    },
  };
  const must = [windowQ];
  const statusFilter = incidentStatusFilter(status);
  if (statusFilter) must.push(statusFilter);
  if (severity) must.push(term(inf, "severity", String(severity).toLowerCase()));
  const resp = await os.search(os.INDICES.incidents, {
    from: skip,
    size: lim,
    track_total_hits: true,
    query: liveIncidentBoardQuery(...must),
    sort: [{ incident_score: "desc" }, { first_seen: "desc" }],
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
    ],
  });
  const total = os.hitsTotal(resp);
  const items = os.sourceHits(resp).map(mapSourceToIncidentListItem);
  return listResult(items, total);
}

module.exports = {
  listAlerts,
  listAlertDetectors,
  countModelAlertsInWindow,
  countListableDetections,
  listAlertsInWindow,
  listIncidentsInWindow,
  getAlert,
  getIncident,
  getHostContext,
  getUserContext,
  getIpContext,
  buildEntityContext,
  submitReview,
  listReviews,
  buildPeerOutlierAlert,
  isReviewableAlertEntity,
  reviewableDetectionMustNot,
  heatmapCellLabel,
  processPairClauses,
  mapOriginsResponse,
  ALLOWED_VERDICTS,
};
