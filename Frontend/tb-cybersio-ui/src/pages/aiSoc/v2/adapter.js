import { DRAWER_DESCRIPTIONS, VULN_KPI_DESCRIPTION } from '../data/kpiDescriptions';

const HIDDEN_MODULES = new Set(["robotic_behavior", "sequence_analysis", "algo_generated_domain"]);

/** Security KPI cards hidden from v2 dashboard grid */
export const HIDDEN_SECURITY_KPI_IDS = new Set(["02", "05", "10"]);

export function filterSecurityKpis(cards) {
  const filtered = (cards || []).filter((c) => {
    // Prefer original catalog id so re-filter after renumber doesn't drop cards.
    const id = String(c.sourceNumber || c.number || c.id || "").padStart(2, "0");
    if (HIDDEN_SECURITY_KPI_IDS.has(id)) return false;
    const t = String(c.title || "").toLowerCase();
    if (t.includes("open vs closed")) return false;
    if (t.includes("peer group")) return false;
    if (t.includes("conversion") && t.includes("incident")) return false;
    return true;
  });
  // Keep original order, then renumber 01…n so UI has no gaps after hides.
  filtered.sort((a, b) =>
    String(a.sourceNumber || a.number || a.id || "")
      .padStart(2, "0")
      .localeCompare(String(b.sourceNumber || b.number || b.id || "").padStart(2, "0"))
  );
  return filtered.map((c, i) => {
    const val = Number(c.value) || 0;
    const change = Number(c.change) || 0;
    // Strip fake trends: zero count or missing delta must not show red "+N%"
    const flat = val === 0 || !change;
    return {
      ...c,
      sourceNumber: String(c.sourceNumber || c.number || c.id || "").padStart(2, "0"),
      number: String(i + 1).padStart(2, "0"),
      change: flat ? 0 : change,
      trend: flat ? "flat" : c.trend === "down" ? "down" : "up",
    };
  });
}

function isHiddenModule(module, category, name) {
  if (module && HIDDEN_MODULES.has(module)) return true;
  const text = `${category || ""} ${name || ""} ${module || ""}`.toLowerCase();
  return /\brobotic\b|\bsequence\b|\bdga\b|algo_generated/.test(text);
}
function mapStatus(s) {
  if (s === "critical") return "critical";
  if (s === "warning") return "warning";
  if (s === "normal") return "normal";
  return "elevated";
}
function sev(s) {
  const x = s.toLowerCase();
  if (x === "critical" || x === "high" || x === "medium" || x === "low" || x === "informational") return x;
  if (x === "info") return "informational";
  return "medium";
}
function widgetVisual(widget) {
  if (widget === "percentage") return "donut";
  if (widget === "gauge") return "baseline-indicator";
  return "number-trend";
}
function fmtTime(iso) {
  try {
    return new Date(iso).toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    });
  } catch {
    return "—";
  }
}
function alertHourlyFromHeatmap(heat) {
  const out = Array(24).fill(0);
  for (const row of heat || []) {
    for (let h = 0; h < 24; h++) out[h] += row[h] || 0;
  }
  return out;
}

/** Daily totals from 7×24 heatmap (fallback when timeline missing). */
function alertDailyFromHeatmap(heat) {
  return (heat || []).map((row) => (row || []).reduce((s, n) => s + (n || 0), 0));
}

function windowSpanMs(data) {
  const from = Date.parse(data?.date_from || data?.from);
  const to = Date.parse(data?.date_to || data?.to);
  if (Number.isFinite(from) && Number.isFinite(to) && to >= from) return to - from;
  return null;
}

function isMultiDayWindow(data) {
  const span = windowSpanMs(data);
  if (span != null) return span > 36 * 3600000;
  const range = data?.range || "24h";
  return range === "7d" || range === "30d";
}

/** Exact OpenSearch histogram bucket for trend chart drill-down. */
export function alertTrendBucketWindow(buckets, index, windowEnd) {
  const startMs = Number(buckets?.[index]?.t);
  if (!Number.isFinite(startMs)) return null;
  const nextMs = Number(buckets?.[index + 1]?.t);
  const endMs = Number.isFinite(nextMs) ? nextMs - 1 : Date.parse(windowEnd);
  if (!Number.isFinite(endMs) || endMs < startMs) return null;
  return {
    date_from: new Date(startMs).toISOString(),
    date_to: new Date(endMs).toISOString(),
  };
}

function formatTrendLabel(range, ms, multiDay) {
  const d = new Date(ms);
  if (multiDay || range === "7d" || range === "30d") {
    return d.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      timeZone: "Asia/Kolkata",
    });
  }
  return d.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Kolkata",
  });
}

/** Prefer dated timeline buckets; fall back to heatmap (hourly 24h / daily rows). */
function buildAlertTrend(data) {
  const range = data.range || "24h";
  const multiDay = isMultiDayWindow(data);
  const chart = data.panels?.threatTrend?.eventsChart;
  if (Array.isArray(chart) && chart.length >= 2) {
    const alertTrendData = chart.map((p) => Number(p.count) || 0);
    const alertTrendLabels = chart.map((p) => formatTrendLabel(range, p.t, multiDay));
    const alertTrendBuckets = chart.map((p) => ({
      t: Number(p.t),
      count: Number(p.count) || 0,
    }));
    return {
      alertTrendData,
      alertTrendLabels,
      alertTrendBuckets,
      alertTrendMax: Math.max(...alertTrendData, 1),
    };
  }
  const events = data.panels?.threatTrend?.events;
  let alertTrendData;
  if (Array.isArray(events) && events.length >= 2) {
    alertTrendData = events.map((n) => Number(n) || 0);
  } else if (multiDay) {
    alertTrendData = alertDailyFromHeatmap(data.panels?.alertHeatmap);
  } else {
    alertTrendData = alertHourlyFromHeatmap(data.panels?.alertHeatmap);
  }
  const step = multiDay ? 86400000 : 3600000;
  const parsedEnd = Date.parse(data.date_to || data.to);
  const end = Number.isFinite(parsedEnd) ? parsedEnd : Date.now();
  const alertTrendLabels = alertTrendData.map((_, i) =>
    formatTrendLabel(range, end - (alertTrendData.length - 1 - i) * step, multiDay)
  );
  const alertTrendBuckets = alertTrendData.map((count, i) => ({
    t: end - (alertTrendData.length - 1 - i) * step,
    count: Number(count) || 0,
  }));
  return {
    alertTrendData,
    alertTrendLabels,
    alertTrendBuckets,
    alertTrendMax: Math.max(...alertTrendData, 1),
  };
}
export function mapKpis(data) {
  return (data.kpis || []).filter(k => !isHiddenModule(k.module, k.category, k.name)).map((k, i) => ({
    number: String(i + 1).padStart(2, "0"),
    title: `${k.category} · ${k.name}`,
    value: k.value,
    unit: k.unit || undefined,
    change: k.changePercent,
    trend: k.trendDirection,
    status: mapStatus(k.status),
    sparkline: k.trend?.length ? k.trend : [0],
    footer: "See what fired",
    visualType: widgetVisual(k.widget),
    widget: k.widget,
    module: k.module,
    kpiKey: k.kpiKey
  }));
}
export function isHiddenAlertModule(module, detector) {
  return isHiddenModule(module, undefined, detector);
}
export const recentAlertWindowMinutes = 15;
export const recentAlertDisplayLimit = 20;

/** Drop noisy robotic / sequence / DGA detectors from the recent strip. */
export function filterVisibleRecentAlerts(alerts) {
  return (alerts || []).filter(
    (a) => !isHiddenAlertModule(a.module, a.detector || a.detector_name),
  );
}

export function filterAlertsByRecentMinutes(alerts, minutes = recentAlertWindowMinutes) {
  const m = Number(minutes);
  if (!Number.isFinite(m) || m <= 0) return alerts || [];
  const cutoff = Date.now() - m * 60 * 1000;
  return (alerts || []).filter((a) => {
    const t = new Date(a.timestamp).getTime();
    return Number.isFinite(t) && t >= cutoff;
  });
}

export function recentStripFromWindow(alerts, limit = recentAlertDisplayLimit) {
  const byId = new Map();
  for (const a of alerts) byId.set(a.id, a);
  return [...byId.values()]
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, limit);
}
export function mapAlert(a) {
  const host = a.entity_type === "host" ? a.entity_value : "";
  const mitre = a.howFired?.mitre?.split("·").map(s => s.trim()) || [];
  return {
    id: a.id,
    severity: sev(a.severity),
    title: a.title || a.detector_name || a.summary?.slice(0, 80) || "Security alert",
    detector: a.detector_name,
    entity: a.entity_value,
    entityType: a.entity_type,
    host,
    user: a.entity_type === "user" ? a.entity_value : undefined,
    score: Math.round(Number(a.score) || 0),
    timestamp: a.time,
    status: a.reviewed && a.verdict ? "closed" : "active",
    mitreTechnique: mitre[0] || a.howFired?.mitre,
    mitreTactic: mitre[1],
    howItFired: a.howFired?.lines?.join(" ") || a.summary || "",
    evidence: a.howFired?.lines?.slice(0, 4) || [a.summary?.slice(0, 60) || "Detection"],
    confidence:
      Number(a.confidence_score) >= 75
        ? "High"
        : Number(a.confidence_score) >= 50
          ? "Medium"
          : "Low",
    eventCount: 1,
    module: a.module
  };
}
function roundScore(n) {
  return Math.round(Number(n) * 10) / 10;
}
function panelWhy(level, why, modules, fallback) {
  const body = why || modules?.join(", ") || fallback;
  if (!body) return fallback;
  return level ? `${level} · ${body}` : body;
}
export function mapUsers(data) {
  return data.panels.topRiskyUsers.map((u, i) => ({
    id: `u${i}`,
    name: u.name,
    score: roundScore(u.score),
    riskLevel: u.level ? String(u.level).toLowerCase() : undefined,
    department: u.department || "—",
    reason: panelWhy(u.level, u.why, u.modules, "Elevated risk"),
    status: u.level === "high" || u.level === "critical" || u.score >= 70 ? "outlier" : "normal",
    loginFailures: u.anomalies || 0,
    privilegeEvents: 0,
    rareEvents: u.anomalies || 0
  }));
}
export function mapHosts(data) {
  return data.panels.topHosts.map((h, i) => {
    const sigBody = (h.signals || []).join(", ") || h.why || h.category || "—";
    const ip = h.ip || "—";
    const signals =
      h.level && ip !== "—"
        ? [ip !== "—" ? `IP ${ip}` : null, h.level, sigBody].filter(Boolean).join(" · ")
        : h.level
          ? `${h.level} · ${sigBody}`
          : sigBody;
    return {
      id: `h${i}`,
      hostname: h.hostname,
      ip,
      score: roundScore(h.score),
      riskLevel: h.level ? String(h.level).toLowerCase() : undefined,
      signals,
    };
  });
}
export function mapIps(data) {
  return (data.panels.topRiskyIps || []).map((ip, i) => ({
    id: `ip${i}`,
    ip: ip.ip,
    score: Math.round((Number(ip.score) || 0) * 100) / 100,
    country: "—",
    attackType: ip.why || (ip.modules || []).join(", ") || "—"
  }));
}
export function mapMitre(data) {
  return data.panels.mitre.map((m, i) => ({
    id: `m${i}`,
    techniqueId: m.id,
    name: m.name,
    count: m.count,
    tactic: m.tactic
  }));
}
export function mapMitreTactics(data) {
  if (data.panels?.mitreByTactic?.length) {
    return data.panels.mitreByTactic.slice(0, 8).map((t, i) => ({
      id: `t${i}`,
      name: t.name,
      count: t.count,
      techniqueCount: t.techniqueCount,
      techniqueIds: t.techniqueIds || [],
    }));
  }
  const byTactic = {};
  for (const m of data.panels.mitre) {
    if (!byTactic[m.tactic]) byTactic[m.tactic] = {
      count: 0,
      techniques: new Set()
    };
    byTactic[m.tactic].count += m.count;
    byTactic[m.tactic].techniques.add(m.id);
  }
  return Object.entries(byTactic).map(([name, v], i) => ({
    id: `t${i}`,
    name,
    count: v.count,
    techniqueCount: v.techniques.size,
    techniqueIds: [...v.techniques],
  })).sort((a, b) => b.count - a.count).slice(0, 8);
}
export function severityDistribution(alerts) {
  const out = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
    informational: 0,
  };
  for (const a of alerts) {
    const raw = String(a.severity || "").toLowerCase();
    if (raw === "informational" || raw === "info") out.informational += 1;
    else out[sev(a.severity)] += 1;
  }
  return out;
}
function mapUnusualActivityRow(row) {
  return {
    time: fmtTime(row.time),
    type: "behavior",
    description: row.event || row.title || row.detector_name,
    severity: sev(row.severity),
    alertId: row.id,
  };
}

/** Append alert-API rows onto the panel list, skipping ids already shown. */
export function mergeUnusualRows(existing, items) {
  const ids = new Set((existing || []).map((r) => r.alertId).filter(Boolean));
  const add = [];
  for (const raw of items || []) {
    const row = mapUnusualActivityRow({
      id: raw.id,
      time: raw.time,
      event: raw.title || raw.detector_name || raw.summary,
      severity: raw.severity || "medium",
    });
    if (!row.alertId || ids.has(row.alertId)) continue;
    ids.add(row.alertId);
    add.push(row);
  }
  return (existing || []).concat(add);
}

/** Same scope as KPI card 11: behavior_analysis · user · high/critical (not incident timeline). */
export function unusualTimeline(data, alerts) {
  const panelRows = (data.panels?.unusualUserActivities || []).map(mapUnusualActivityRow);
  if (panelRows.length) return panelRows;
  return alerts
    .filter(
      (a) =>
        a.module === "behavior_analysis" &&
        String(a.entity_type || "").toLowerCase() === "user" &&
        (a.severity === "high" || a.severity === "critical")
    )
    .slice(0, 8)
    .map((a) => ({
      time: fmtTime(a.time),
      type: "behavior",
      description: a.title || a.summary?.slice(0, 80) || a.detector_name,
      severity: sev(a.severity),
      alertId: a.id,
    }));
}
function detectorSamples(alerts, match, limit = 5) {
  return alerts.filter(a => match.test(a.detector_name || "") || match.test(a.module || "")).slice(0, limit).map(a => ({
    id: a.id,
    entity: a.entity_value,
    severity: sev(a.severity),
    detail: a.title || a.summary?.slice(0, 60) || a.detector_name,
    meta: a.entity_type === "user" ? a.entity_value : a.detector_name,
    time: fmtTime(a.time)
  }));
}
export function buildAiSummary(data, _alerts) {
  const total =
    data.header?.totalAlerts ?? data.panels?.threatTrend?.totalEvents ?? data.header?.openAlerts ?? 0;
  const highConf = data.header?.highConfidenceAlerts ?? 0;
  const accuracy =
    data.header?.highConfidenceRate ??
    (total ? Math.round((highConf / total) * 1000) / 10 : 0);
  const sev = data.panels?.severityBreakdown || {};
  const highSevShare =
    total > 0 ? Math.round(((Number(sev.high) || 0) / total) * 1000) / 10 : 0;
  const topMitre = data.panels?.mitre?.[0];
  const topModule = [...(data.kpis || [])].sort((a, b) => b.value - a.value).find(k => k.widget === "percentage" || k.widget === "counter");
  const parts = [];
  if (total) parts.push(`${total} detections in window`);
  if (topMitre) parts.push(`top MITRE ${topMitre.id} (${topMitre.count} hits)`);
  if (topModule) parts.push(`elevated ${topModule.name.toLowerCase()} (${topModule.value}${topModule.unit})`);
  const takeaway = parts.length ? `${parts.join(". ")}. Review highest-severity detections first.` : "No significant detections in the selected window.";
  return {
    accuracy,
    highSevShare,
    accuracyLabel:
      accuracy >= 60 ? "High Quality" : accuracy >= 25 ? "Moderate" : "Low Signal",
    triageSec: data.header.ingestLagSec ?? null,
    takeaway
  };
}
function formatTrendPct(n) {
  if (n == null || !Number.isFinite(Number(n))) return null;
  const c = Math.round(Number(n) * 10) / 10;
  if (!c) return null; // flat — no up/down arrow
  return `${c > 0 ? "+" : ""}${c}%`;
}
export function heroStats(data, _alerts) {
  const h = data.header;
  const labels = h.threatLabels || ["Low", "Guarded", "Elevated", "High", "Severe"];
  const levelIdx = Math.min(Math.max(0, h.threatLevel), labels.length - 1);
  const crit =
    h.criticalAlerts ??
    data.panels?.threatTrend?.criticalAlerts ??
    0;
  const totalAlerts = h.totalAlerts ?? h.openAlerts ?? 0;
  return {
    threatLevel: labels[levelIdx]?.toUpperCase() || "LOW",
    threatScore: `${h.threatLevel} / ${labels.length - 1}`,
    threatSubtitle: labels[levelIdx] || "Live NG SIEM posture",
    activeAlerts: totalAlerts,
    // Zero count ⇒ no trend badge (same rule as KPI cards)
    activeAlertsTrend: totalAlerts === 0 ? null : formatTrendPct(h.alertsTrendPercent),
    criticalAlerts: crit,
    criticalAlertsTrend: crit === 0 ? null : formatTrendPct(h.criticalAlertsTrendPercent),
  };
}
export function headerStats(data) {
  const open = data.header.activeIncidents || 0;
  const closed = data.header.closedIncidents ?? 0;
  return {
    criticalIncidents:
      data.header.openCriticalIncidents ?? data.panels?.threatTrend?.criticalIncidents ?? 0,
    openIncidents: open,
    closedIncidents: closed,
    openAlerts: data.header.openAlerts
  };
}
export function openIncidentPct(data) {
  const open = data.header.activeIncidents || 0;
  const total = data.header.incidentsInWindow ?? open + (data.header.closedIncidents ?? 0);
  if (!total) return 0;
  return Math.round(open / total * 100);
}
function mapPeerGroups(pg) {
  if (!pg?.groups?.length) return [];
  return pg.groups.map(g => ({
    id: g.id,
    name: g.label,
    members: g.memberCount,
    outliers: g.outlierCount,
    riskScore: Math.round(g.score),
    adSync: g.type === "ad" || g.type === "department"
  }));
}
function liveAlertsAsList(live) {
  return live.map((a) => ({
    id: a.id,
    time: a.timestamp,
    module: a.module || "",
    detector_name: a.detector,
    entity_type: a.entityType || "",
    entity_value: a.entity,
    severity: a.severity,
    score: a.score ?? 0,
    confidence_score: a.confidence === "High" ? 0.85 : a.confidence === "Medium" ? 0.6 : 0.3,
    title: a.title,
    summary: a.howItFired,
    verdict: null,
    reviewed: a.status === "closed",
  }));
}

export function buildPanelData(data, alerts, peerGroups, liveAlerts = []) {
  if (!data?.panels) return null;
  const liveList = liveAlerts.length ? liveAlertsAsList(liveAlerts) : alerts;
  const sevOs = data.panels.severityBreakdown;
  const { alertTrendData, alertTrendLabels, alertTrendBuckets, alertTrendMax } = buildAlertTrend(data);
  const pgOutliers = peerGroups?.outliers ?? 0;
  const pgMembers = peerGroups?.members ?? 0;
  const mapRareRow = (row) => ({
    time: fmtTime(row.time),
    description: row.event || row.title || row.detector_name || "Rare event",
    severity: sev(row.severity),
    alertId: row.id,
  });
  const panelRare = (data.panels.highRiskRareEvents || []).map(mapRareRow);
  const rareEventTimeline = panelRare.length
    ? panelRare.slice(0, 6)
    : liveList
        .filter(
          (a) =>
            a.module === "event_rarity" &&
            (a.severity === "high" || a.severity === "critical")
        )
        .slice(0, 6)
        .map((a) => ({
          time: fmtTime(a.time),
          description: a.title || a.summary?.slice(0, 80) || a.detector_name,
          severity: sev(a.severity),
          alertId: a.id,
        }));
  const rosterUsers = (data.panels?.riskyUserRoster || []).map((u, i) => ({
    id: `ru${i}`,
    name: u.name,
    score: roundScore(u.score),
    riskLevel: u.level || undefined,
    department: "—",
    reason: u.modules?.length ? `${u.level || "elevated"} · ${u.modules.join(", ")}` : "Elevated risk",
    status: u.level === "high" || u.level === "critical" || u.score >= 70 ? "outlier" : "normal",
    loginFailures: u.detections || 0,
    privilegeEvents: 0,
    rareEvents: 0,
  }));
  return {
    riskyUsers: mapUsers(data),
    riskyUserRoster: rosterUsers.length ? rosterUsers : mapUsers(data),
    riskyUserCount: data.panels?.riskyUserCount ?? rosterUsers.length,
    riskyHosts: mapHosts(data),
    riskyIPs: mapIps(data),
    mitreTechniques: mapMitre(data),
    mitreTactics: mapMitreTactics(data),
    severityDistribution: sevOs
      ? {
          critical: sevOs.critical,
          high: sevOs.high,
          medium: sevOs.medium,
          low: sevOs.low,
          informational: sevOs.informational ?? 0,
        }
      : severityDistribution(alerts),
    alertTrendData,
    alertTrendLabels,
    alertTrendBuckets,
    alertTrendMax,
    openIncidentPct: openIncidentPct(data),
    openIncidents: data.header.activeIncidents || 0,
    closedIncidents: data.header.closedIncidents ?? 0,
    unusualActivityTimeline: unusualTimeline(data, liveList),
    unusualUserActivityTotal: data.panels?.unusualUserActivityTotal ?? null,
    rareEventTimeline,
    peerGroups: mapPeerGroups(peerGroups),
    totalAlerts:
      data.panels?.threatTrend?.totalEvents ?? data.header?.totalAlerts ?? data.header?.openAlerts ?? 0,
    outlierRate: pgMembers > 0 ? Math.round(pgOutliers / pgMembers * 1000) / 10 : 0,
    highRiskOutliers: pgOutliers,
    bruteForceSamples: (data.panels.bruteForceDetections || []).map((d) => ({
      id: d.id,
      entity: d.entity_value,
      severity: sev(d.severity),
      detail: d.event || d.detector_name,
      meta: d.detector_name || "behavior_login_failure_ratio",
      time: fmtTime(d.time),
    })),
    privilegeSamples: (data.panels.privilegeEscalationDetections || []).length
      ? (data.panels.privilegeEscalationDetections || []).map((d) => ({
          id: d.id,
          entity: d.entity_value,
          severity: sev(d.severity),
          detail: d.event || d.detector_name,
          meta: d.detector_name || "privilege-escalation",
          time: fmtTime(d.time),
        }))
      : detectorSamples(liveList, /privilege/i),
    rangeLabel: data.range
  };
}

export function mapVulnSummaryToKpi(data) {
  const summary = data?.summary || {};
  const scanners = data?.scanners || {};
  const critical = Number(summary.critical) || 0;
  const high = Number(summary.high) || 0;
  const medium = Number(summary.medium) || 0;
  const low = Number(summary.low) || 0;
  const informational = Number(summary.informational) || 0;
  const total =
    Number(summary.total) || critical + high + medium + low + informational;
  let status = "elevated";
  if (critical >= 500) status = "critical";
  else if (critical >= 100 || high >= 3000) status = "warning";
  return {
    kpiKey: "all-scanner-vulns",
    title: "All Scanner Vulnerabilities",
    description: VULN_KPI_DESCRIPTION,
    value: total,
    unit: "vulnerabilities",
    change: 0,
    trend: "flat",
    status,
    sparkline: [critical, high, medium, low].filter((n) => n > 0),
    footer: "By severity · all VA scanners",
    visualType: "severity-bars",
    meta: { critical, high, medium, low, informational },
    drillDown: {
      type: "vuln-scanners",
      title: "Vulnerability Summary",
      subtitle: `${total.toLocaleString()} total across all scanners`,
      summary,
      scanners,
    },
  };
}
const SEVERITY_WORD = { critical: "critical", high: "high", medium: "medium", low: "low" };

const STATIC_DRAWER_INFO = DRAWER_DESCRIPTIONS;

/** Helper text for drawers not opened from a KPI card (those carry the card's own description). */
export function drawerDescription(entry) {
  if (!entry) return "";
  if (entry.type === "review") {
    if (entry.reviewAlert?.id) return STATIC_DRAWER_INFO.alert;
    return STATIC_DRAWER_INFO[entry.reviewEntityType] || "";
  }
  if (entry.type !== "time-slice") return STATIC_DRAWER_INFO[entry.type] || "";

  const f = entry.timeSliceFilter || {};
  const sevs = (f.severities?.length ? f.severities : f.severity ? [f.severity] : [])
    .map((s) => SEVERITY_WORD[String(s).toLowerCase()] || String(s).toLowerCase());
  let text = sevs.length
    ? `${sevs.join(" and ").replace(/^./, (c) => c.toUpperCase())} severity detections in the selected window`
    : "All detections in the selected window";
  if (f.mitre && f.mitreTechniques?.length) text += `, filtered to MITRE techniques in the "${f.mitre}" tactic`;
  else if (f.mitreTechniques?.length) text += `, filtered to MITRE ATT&CK ${f.mitreTechniques.join(", ")}`;
  else if (f.mitre) text += `, filtered to MITRE ATT&CK tactic ${f.mitre}`;
  if (f.module) text += `, from the ${String(f.module).replace(/_/g, " ")} module`;
  if (f.entity) text += `, involving ${f.entity}`;
  if (f.detector) text += `, raised by ${f.detector} detectors`;
  if (f.unreviewed) text += ", not yet reviewed by an analyst";
  const scoped = sevs.length || f.mitre || f.mitreTechniques?.length || f.module || f.entity || f.detector || f.unreviewed;
  return scoped
    ? `${text}. Review each alert for entity context, severity, and evidence before escalating or closing.`
    : "Complete list of detections in the selected window, newest first. Use filters and severity to prioritize triage, then open any row for full alert detail and entity risk context.";
}
