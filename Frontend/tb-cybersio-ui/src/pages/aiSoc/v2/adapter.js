const HIDDEN_MODULES = new Set(["robotic_behavior", "sequence_analysis", "algo_generated_domain"]);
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
  if (x === "critical" || x === "high" || x === "medium" || x === "low") return x;
  if (x === "informational" || x === "info") return "low";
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
export function mapKpis(data) {
  return data.kpis.filter(k => !isHiddenModule(k.module, k.category, k.name)).map((k, i) => ({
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
    confidence: a.confidence_score >= 0.75 ? "High" : a.confidence_score >= 0.5 ? "Medium" : "Low",
    eventCount: 1,
    module: a.module
  };
}
export function mapUsers(data) {
  return data.panels.topRiskyUsers.map((u, i) => ({
    id: `u${i}`,
    name: u.name,
    score: Math.round(u.score),
    department: u.department || "—",
    reason: u.why || u.modules?.join(", ") || "Elevated risk",
    status: u.level === "high" || u.level === "critical" || u.score >= 60 ? "outlier" : "normal",
    loginFailures: u.anomalies || 0,
    privilegeEvents: 0,
    rareEvents: u.anomalies || 0
  }));
}
export function mapHosts(data) {
  return data.panels.topHosts.map((h, i) => ({
    id: `h${i}`,
    hostname: h.hostname,
    ip: h.ip || "—",
    score: Math.round(h.score),
    signals: (h.signals || []).join(", ") || h.why || h.category || "—"
  }));
}
export function mapIps(data) {
  return (data.panels.topRiskyIps || []).map((ip, i) => ({
    id: `ip${i}`,
    ip: ip.ip,
    score: Math.round(ip.score),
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
    techniqueCount: v.techniques.size
  })).sort((a, b) => b.count - a.count).slice(0, 8);
}
export function severityDistribution(alerts) {
  const out = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0
  };
  for (const a of alerts) out[sev(a.severity)] += 1;
  return out;
}
export function unusualTimeline(data, alerts) {
  const fromAlerts = alerts.filter(a => /behavior|peer/i.test(a.module || "")).slice(0, 8).map(a => ({
    time: fmtTime(a.time),
    type: /peer/i.test(a.module) ? "peer" : "behavior",
    description: a.title || a.summary?.slice(0, 80) || a.detector_name,
    severity: sev(a.severity),
    alertId: a.id
  }));
  if (fromAlerts.length) return fromAlerts;
  return data.panels.timeline.slice(0, 8).map(ev => ({
    time: fmtTime(ev.time),
    type: ev.module?.includes("peer") ? "peer" : ev.module?.includes("rarity") ? "rarity" : "behavior",
    description: ev.event,
    severity: sev(ev.severity),
    alertId: ev.id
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
export function buildAiSummary(data, alerts) {
  const highConf = alerts.filter(a => a.confidence_score >= 0.75).length;
  const accuracy = alerts.length ? Math.round(highConf / alerts.length * 1000) / 10 : 0;
  const topMitre = data.panels.mitre[0];
  const topModule = [...data.kpis].sort((a, b) => b.value - a.value).find(k => k.widget === "percentage" || k.widget === "counter");
  const parts = [];
  if (data.header.openAlerts) parts.push(`${data.header.openAlerts} open alerts in window`);
  if (topMitre) parts.push(`top MITRE ${topMitre.id} (${topMitre.count} hits)`);
  if (topModule) parts.push(`elevated ${topModule.name.toLowerCase()} (${topModule.value}${topModule.unit})`);
  const takeaway = parts.length ? `${parts.join(". ")}. Review highest-severity detections first.` : "No significant detections in the selected window.";
  return {
    accuracy,
    accuracyLabel: accuracy >= 80 ? "High Quality" : accuracy >= 50 ? "Moderate" : "Low Signal",
    triageSec: data.header.ingestLagSec ?? null,
    modelLabel: `NG SIEM · ${data.header.sensors} hosts · ${Math.round(data.header.eps)} eps`,
    takeaway
  };
}
export function heroStats(data, alerts) {
  const h = data.header;
  const labels = h.threatLabels || ["Low", "Guarded", "Elevated", "High", "Severe"];
  const levelIdx = Math.min(Math.max(0, h.threatLevel), labels.length - 1);
  const sevDist = severityDistribution(alerts);
  const crit = sevDist.critical || data.panels.threatTrend.criticalAlerts || h.openCriticalIncidents || 0;
  const alertKpi = data.kpis.find(k => /anomaly rate|alert/i.test(k.name));
  const critKpi = data.kpis.find(k => /high risk entity|critical/i.test(k.name));
  return {
    threatLevel: labels[levelIdx]?.toUpperCase() || "LOW",
    threatScore: `${h.threatLevel} / ${labels.length - 1}`,
    threatSubtitle: labels[levelIdx] || "Live NG SIEM posture",
    activeAlerts: h.openAlerts,
    activeAlertsTrend: alertKpi ? `${alertKpi.changePercent > 0 ? "+" : ""}${alertKpi.changePercent}%` : "—",
    criticalAlerts: crit,
    criticalAlertsTrend: critKpi ? `${critKpi.changePercent > 0 ? "+" : ""}${critKpi.changePercent}%` : "—"
  };
}
export function headerStats(data) {
  const open = data.header.activeIncidents || 0;
  const closed = Math.max(0, data.panels.incidentTrend.total - open);
  return {
    criticalIncidents: data.header.openCriticalIncidents ?? data.panels.threatTrend.criticalIncidents ?? 0,
    openIncidents: open,
    closedIncidents: closed,
    openAlerts: data.header.openAlerts
  };
}
export function openIncidentPct(data) {
  const open = data.header.activeIncidents || 0;
  const total = data.panels.incidentTrend.total || open;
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
export function buildPanelData(data, alerts, peerGroups) {
  const alertTrendData = alertHourlyFromHeatmap(data.panels.alertHeatmap);
  const alertTrendMax = Math.max(...alertTrendData, 1);
  const pgOutliers = peerGroups?.outliers ?? 0;
  const pgMembers = peerGroups?.members ?? 0;
  const rareEventTimeline = alerts.filter(a => /rarity|rare/i.test(a.module || "") || /rare/i.test(a.detector_name || "")).slice(0, 6).map(a => ({
    time: fmtTime(a.time),
    description: a.title || a.summary?.slice(0, 80) || a.detector_name,
    severity: sev(a.severity),
    alertId: a.id
  }));
  const fallbackRare = data.panels.timeline.filter(ev => /rarity|rare/i.test(ev.module || ev.event)).slice(0, 6).map(ev => ({
    time: fmtTime(ev.time),
    description: ev.event,
    severity: sev(ev.severity),
    alertId: ev.id
  }));
  return {
    riskyUsers: mapUsers(data),
    riskyHosts: mapHosts(data),
    riskyIPs: mapIps(data),
    mitreTechniques: mapMitre(data),
    mitreTactics: mapMitreTactics(data),
    severityDistribution: severityDistribution(alerts),
    alertTrendData,
    alertTrendMax,
    openIncidentPct: openIncidentPct(data),
    openIncidents: data.header.activeIncidents || 0,
    closedIncidents: Math.max(0, data.panels.incidentTrend.total - (data.header.activeIncidents || 0)),
    unusualActivityTimeline: unusualTimeline(data, alerts),
    rareEventTimeline: rareEventTimeline.length ? rareEventTimeline : fallbackRare,
    peerGroups: mapPeerGroups(peerGroups),
    totalAlerts: data.header.openAlerts,
    outlierRate: pgMembers > 0 ? Math.round(pgOutliers / pgMembers * 1000) / 10 : 0,
    highRiskOutliers: pgOutliers,
    bruteForceSamples: detectorSamples(alerts, /login_failure|brute/i),
    privilegeSamples: detectorSamples(alerts, /privilege/i),
    rangeLabel: data.range
  };
}