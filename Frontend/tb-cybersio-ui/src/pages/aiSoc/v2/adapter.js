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
export function recentStripFromWindow(alerts, limit = 6) {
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
    confidence: a.confidence_score >= 0.75 ? "High" : a.confidence_score >= 0.5 ? "Medium" : "Low",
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
    low: 0
  };
  for (const a of alerts) out[sev(a.severity)] += 1;
  return out;
}
export function unusualTimeline(data, alerts) {
  const fromAlerts = alerts
    .filter(
      (a) =>
        /behavior/i.test(a.module || "") &&
        String(a.entity_type || "").toLowerCase() === "user" &&
        /high|critical/i.test(String(a.severity || ""))
    )
    .slice(0, 8)
    .map((a) => ({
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
  const topMitre = data.panels?.mitre?.[0];
  const topModule = [...(data.kpis || [])].sort((a, b) => b.value - a.value).find(k => k.widget === "percentage" || k.widget === "counter");
  const parts = [];
  if (data.header.openAlerts) parts.push(`${data.header.openAlerts} open alerts in window`);
  if (topMitre) parts.push(`top MITRE ${topMitre.id} (${topMitre.count} hits)`);
  if (topModule) parts.push(`elevated ${topModule.name.toLowerCase()} (${topModule.value}${topModule.unit})`);
  const takeaway = parts.length ? `${parts.join(". ")}. Review highest-severity detections first.` : "No significant detections in the selected window.";
  return {
    accuracy,
    accuracyLabel: accuracy >= 80 ? "High Quality" : accuracy >= 50 ? "Moderate" : "Low Signal",
    triageSec: data.header.ingestLagSec ?? null,
    takeaway
  };
}
function formatTrendPct(n) {
  if (n == null || !Number.isFinite(n)) return "—";
  return `${n > 0 ? "+" : ""}${n}%`;
}
export function heroStats(data, _alerts) {
  const h = data.header;
  const labels = h.threatLabels || ["Low", "Guarded", "Elevated", "High", "Severe"];
  const levelIdx = Math.min(Math.max(0, h.threatLevel), labels.length - 1);
  const crit =
    h.criticalAlerts ??
    data.panels?.threatTrend?.criticalAlerts ??
    0;
  return {
    threatLevel: labels[levelIdx]?.toUpperCase() || "LOW",
    threatScore: `${h.threatLevel} / ${labels.length - 1}`,
    threatSubtitle: labels[levelIdx] || "Live NG SIEM posture",
    activeAlerts: h.openAlerts,
    activeAlertsTrend: formatTrendPct(h.alertsTrendPercent),
    criticalAlerts: crit,
    criticalAlertsTrend: formatTrendPct(h.criticalAlertsTrendPercent)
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
function trendFromHeaderOrSpark(headerPct, spark) {
  if (headerPct != null && Number.isFinite(Number(headerPct))) {
    const c = Math.round(Number(headerPct) * 10) / 10;
    return { change: c, trend: c >= 0 ? "up" : "down" };
  }
  const s = spark?.length ? spark : [0];
  if (s.length < 2) return { change: 0, trend: "up" };
  const a = s[s.length - 2];
  const b = s[s.length - 1];
  const change = a ? Math.round(((b - a) / Math.max(a, 1)) * 1000) / 10 : 0;
  return { change, trend: b >= a ? "up" : "down" };
}

function modKpiValue(dashboard, moduleId, key) {
  const row = (dashboard.kpis || []).find((k) => k.module === moduleId && k.kpiKey === key);
  return row != null ? Number(row.value) : null;
}

function countDetectorAlerts(alerts, pattern) {
  const re = pattern;
  return (alerts || []).filter(
    (a) => re.test(a.detector_name || "") || re.test(a.module || "") || re.test(a.title || "")
  ).length;
}

function countUnusualUserAlerts(alerts) {
  return (alerts || []).filter(
    (a) =>
      a.module === "behavior_analysis" &&
      String(a.entity_type || "").toLowerCase() === "user" &&
      /^(high|critical)$/i.test(String(a.severity || ""))
  ).length;
}

/** 15-card Security KPI grid (Figma) — sourced from dashboard header + panels, not module KPI tiles. */
export function buildSecurityKpis(dashboard, panelData, alertItems = []) {
  if (!dashboard?.panels || !panelData) return [];
  const h = dashboard.header;
  const eventsSpark = dashboard.panels.threatTrend?.events || panelData.alertTrendData || [];
  const alertSpark = panelData.alertTrendData?.length ? panelData.alertTrendData : eventsSpark;
  const critInc =
    h.openCriticalIncidents ?? dashboard.panels.threatTrend?.criticalIncidents ?? 0;
  const openPct = panelData.openIncidentPct ?? openIncidentPct(dashboard);
  const sev = panelData.severityDistribution || { critical: 0, high: 0, medium: 0, low: 0 };
  const critHigh = (sev.critical || 0) + (sev.high || 0);
  const riskyUsers =
    dashboard.panels?.riskyUserCount ??
    dashboard.panels?.riskyUserRoster?.length ??
    panelData.riskyUsers.length;
  const riskyHosts =
    modKpiValue(dashboard, "string_comparators", "highRisk") ?? panelData.riskyHosts.length;
  const mitreTech = panelData.mitreTechniques || [];
  const mitreTac = panelData.mitreTactics || [];
  const unusualN = countUnusualUserAlerts(alertItems);
  const rareN = modKpiValue(dashboard, "event_rarity", "highRisk") ?? 0;
  const bruteN = dashboard.panels?.bruteForceCount ?? panelData.bruteForceSamples?.length ?? 0;
  const privN =
    dashboard.panels?.privilegeEscalationCount ?? panelData.privilegeSamples?.length ?? 0;
  const convBeh = modKpiValue(dashboard, "behavior_analysis", "conversion") ?? 0;
  const convPeer = modKpiValue(dashboard, "peer_group_analysis", "conversion") ?? 0;
  const convStr = modKpiValue(dashboard, "string_comparators", "conversion") ?? 0;
  const convAvg = Math.round(((convBeh + convPeer + convStr) / 3) * 10) / 10;
  const t1 = trendFromHeaderOrSpark(h.criticalAlertsTrendPercent, eventsSpark);
  const t2 = trendFromHeaderOrSpark(null, [openPct, openPct]);
  const tAlerts = trendFromHeaderOrSpark(h.alertsTrendPercent, alertSpark);

  const card = (n, title, opts) => ({
    number: String(n).padStart(2, "0"),
    title,
    value: opts.value,
    displayValue: opts.displayValue,
    unit: opts.unit || "",
    change: opts.change ?? 0,
    trend: opts.trend ?? "up",
    status: opts.status ?? "elevated",
    sparkline: opts.sparkline || [0],
    footer: "See what fired",
    visualType: opts.visualType || "number-trend",
    widget: opts.widget,
    meta: opts.meta,
    tags: opts.tags,
    bars: opts.bars,
    timeSliceFilter: opts.timeSliceFilter,
    timeSliceTitle: opts.timeSliceTitle,
    timeSliceSubtitle: opts.timeSliceSubtitle,
    module: opts.module,
    kpiKey: opts.kpiKey,
    mitre: opts.mitre,
    entityList: opts.entityList,
    drillDown: opts.drillDown,
  });

  return [
    card(1, "Critical Security Incidents", {
      value: critInc,
      unit: "open",
      ...t1,
      status: critInc > 0 ? "critical" : "normal",
      sparkline: eventsSpark.slice(-10),
      visualType: "number-trend",
      timeSliceFilter: { severity: "critical" },
      timeSliceTitle: "Critical Incidents",
    }),
    card(2, "Open vs Closed Incidents", {
      value: openPct,
      displayValue: `${openPct}%`,
      unit: "open",
      change: t2.change,
      trend: openPct > 50 ? "up" : "down",
      status: openPct > 40 ? "warning" : "normal",
      sparkline: [panelData.closedIncidents, panelData.openIncidents],
      visualType: "donut",
      widget: "percentage",
      meta: { open: panelData.openIncidents, closed: panelData.closedIncidents },
      timeSliceTitle: "Incident posture",
      timeSliceSubtitle: `Open ${panelData.openIncidents} · Closed ${panelData.closedIncidents}`,
    }),
    card(3, "Risky Users", {
      value: riskyUsers,
      unit: "users",
      change: tAlerts.change,
      trend: tAlerts.trend,
      sparkline: alertSpark.slice(-10),
      visualType: "score-rank",
      entityList: "users",
      timeSliceTitle: "Risky users",
      timeSliceSubtitle: "Users with detections in window · ranked by entity-risk score",
    }),
    card(4, "Risky Assets (Hosts)", {
      value: riskyHosts,
      unit: "hosts",
      change: tAlerts.change,
      trend: tAlerts.trend,
      sparkline: alertSpark.slice(-10),
      visualType: "score-rank",
      timeSliceTitle: "Risky hosts",
      timeSliceSubtitle: "String comparators · high-confidence matches",
      timeSliceFilter: { module: "string_comparators", kpiKey: "highRisk" },
    }),
    card(5, "Peer Group Outliers", {
      value: panelData.outlierRate,
      displayValue: `${panelData.outlierRate}%`,
      unit: "outlier rate",
      change: 6,
      trend: "up",
      status: panelData.outlierRate > 5 ? "warning" : "normal",
      sparkline: [panelData.outlierRate],
      visualType: "percentage-outliers",
      widget: "percentage",
      meta: { highRisk: panelData.highRiskOutliers, outliers: panelData.highRiskOutliers },
      module: "peer_group_analysis",
      kpiKey: "rate",
    }),
    card(6, "MITRE ATT&CK Techniques", {
      value: mitreTech.length,
      unit: "techniques",
      change: 8,
      trend: "up",
      sparkline: mitreTech.map((m) => m.count).slice(0, 10),
      visualType: "mitre-count",
      tags: mitreTech.slice(0, 3).map((m) => m.techniqueId),
      mitre: mitreTech[0]?.techniqueId,
      timeSliceTitle: "MITRE techniques",
    }),
    card(7, "Top MITRE Tactics", {
      value: mitreTac.length,
      unit: "tactics",
      change: 14,
      trend: "up",
      sparkline: mitreTac.map((m) => m.count).slice(0, 10),
      visualType: "mitre-count",
      tags: mitreTac.slice(0, 3).map((m) => m.name?.slice(0, 8) || "TA"),
      timeSliceTitle: "MITRE tactics",
    }),
    card(8, "Alert Severity Distribution", {
      value: critHigh,
      displayValue: String(critHigh),
      unit: "crit+high",
      change: 4.2,
      trend: "up",
      status: "warning",
      sparkline: [sev.critical, sev.high, sev.medium, sev.low],
      visualType: "severity-bars",
      meta: sev,
      timeSliceFilter: { severity: "high" },
      timeSliceTitle: "High & critical alerts",
    }),
    card(9, "Security Alert Trend", {
      value: panelData.totalAlerts ?? h.openAlerts ?? 0,
      unit: "alerts",
      ...tAlerts,
      sparkline: alertSpark.slice(-12),
      visualType: "line-chart",
      timeSliceTitle: "All Alerts",
      timeSliceSubtitle: `${panelData.totalAlerts ?? h.openAlerts ?? 0} open alerts in window`,
    }),
    card(10, "Alert → Incident Conversion", {
      value: convAvg,
      displayValue: `${convAvg}%`,
      unit: "conversion",
      change: 3,
      trend: "up",
      status: "warning",
      sparkline: [convBeh, convPeer, convStr],
      visualType: "percentage-bars",
      widget: "percentage",
      bars: [
        { label: "behavior", value: convBeh, color: "#38bdf8" },
        { label: "peer_group", value: convPeer, color: "#38bdf8" },
        { label: "string", value: convStr, color: "#38bdf8" },
      ],
      module: "behavior_analysis",
      kpiKey: "conversion",
    }),
    card(11, "Unusual User Activities", {
      value: unusualN,
      unit: "high-risk",
      change: 9,
      trend: "up",
      sparkline: alertSpark.slice(-8),
      visualType: "timeline",
      drillDown: {
        type: "alerts",
        title: "Unusual user activities",
        subtitle: "Behavior analysis · high/critical · user accounts only",
        filter: { module: "behavior_analysis", kpiKey: "unusualUsers" },
      },
    }),
    card(12, "Top Risky IPs", {
      value: panelData.riskyIPs?.length || 0,
      unit: "IPs",
      change: 7,
      trend: "up",
      sparkline: (panelData.riskyIPs || []).map((ip) => ip.score).slice(0, 10),
      visualType: "score-rank",
      timeSliceTitle: "Risky IPs",
    }),
    card(13, "High-Risk Rare Events", {
      value: rareN,
      unit: "rare events",
      change: 25,
      trend: "up",
      status: rareN > 0 ? "critical" : "normal",
      sparkline: alertSpark.slice(-6),
      visualType: "timeline",
      module: "event_rarity",
      kpiKey: "highRisk",
    }),
    card(14, "Brute-Force Attacks", {
      value: bruteN,
      unit: "T1110",
      change: 20,
      trend: "up",
      status: bruteN > 0 ? "critical" : "normal",
      sparkline: alertSpark.slice(-10),
      visualType: "number-trend",
      module: "behavior_analysis",
      mitre: "T1110",
      drillDown: {
        type: "alerts",
        title: "Brute-force detections",
        subtitle: `${bruteN} detections · MITRE T1110 · behavior analysis`,
        filter: { module: "behavior_analysis", mitre: "T1110" },
      },
      timeSliceFilter: { module: "behavior_analysis", mitre: "T1110" },
      timeSliceTitle: "Brute-force detections",
      timeSliceSubtitle: `${bruteN} detections · MITRE T1110 · behavior analysis`,
    }),
    card(15, "Privilege Escalation", {
      value: privN,
      unit: "T1548",
      change: 15,
      trend: "up",
      status: privN > 0 ? "warning" : "normal",
      sparkline: alertSpark.slice(-8),
      visualType: "baseline-indicator",
      widget: "gauge",
      drillDown: {
        type: "alerts",
        title: "Privilege escalation",
        subtitle: `${privN} detections · behavior_privilege_abuse · peer privilege`,
        filter: { detector: "privilege" },
      },
      timeSliceFilter: { detector: "privilege" },
      timeSliceTitle: "Privilege escalation",
      timeSliceSubtitle: `${privN} detections · behavior_privilege_abuse · peer privilege`,
    }),
  ];
}

export function buildPanelData(data, alerts, peerGroups, liveAlerts = []) {
  if (!data?.panels) return null;
  const liveList = liveAlerts.length ? liveAlertsAsList(liveAlerts) : alerts;
  const sevOs = data.panels.severityBreakdown;
  const alertTrendData = alertHourlyFromHeatmap(data.panels.alertHeatmap);
  const alertTrendMax = Math.max(...alertTrendData, 1);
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
    severityDistribution: sevOs ? { critical: sevOs.critical, high: sevOs.high, medium: sevOs.medium, low: sevOs.low } : severityDistribution(alerts),
    alertTrendData,
    alertTrendMax,
    openIncidentPct: openIncidentPct(data),
    openIncidents: data.header.activeIncidents || 0,
    closedIncidents: data.header.closedIncidents ?? 0,
    unusualActivityTimeline: unusualTimeline(data, liveList),
    rareEventTimeline,
    peerGroups: mapPeerGroups(peerGroups),
    totalAlerts: data.header.openAlerts,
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
    privilegeSamples: detectorSamples(liveList, /privilege/i),
    rangeLabel: data.range
  };
}