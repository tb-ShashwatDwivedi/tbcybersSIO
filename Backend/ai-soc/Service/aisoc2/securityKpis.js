const os = require("./os");
const { getDashboard, getDashboardKpisList } = require("./dashboard");
const { listPeerGroups } = require("./peers");
const { rangeToGte } = require("./modules");
const { det: df, term, terms } = require("./fields");

const CARD_IDS = [
  "01",
  "02",
  "03",
  "04",
  "05",
  "06",
  "07",
  "08",
  "09",
  "10",
  "11",
  "12",
  "13",
  "14",
  "15",
];

function alertHourlyFromHeatmap(heat) {
  const out = Array(24).fill(0);
  for (const row of heat || []) {
    for (let h = 0; h < 24; h++) out[h] += row[h] || 0;
  }
  return out;
}

function openIncidentPct(header) {
  const open = header.activeIncidents || 0;
  const total = header.incidentsInWindow ?? open + (header.closedIncidents ?? 0);
  if (!total) return 0;
  return Math.round((open / total) * 100);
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

function modKpiValue(kpis, moduleId, key) {
  const row = (kpis || []).find((k) => k.module === moduleId && k.kpiKey === key);
  return row != null ? Number(row.value) : null;
}

function mapMitreTechniques(panels) {
  return (panels?.mitre || []).map((m) => ({
    techniqueId: m.id,
    name: m.name,
    count: m.count,
    tactic: m.tactic,
  }));
}

function mapMitreTactics(panels) {
  if (panels?.mitreByTactic?.length) {
    return panels.mitreByTactic.slice(0, 8);
  }
  const byTactic = {};
  for (const m of panels?.mitre || []) {
    if (!byTactic[m.tactic]) byTactic[m.tactic] = { count: 0, techniques: new Set() };
    byTactic[m.tactic].count += m.count;
    byTactic[m.tactic].techniques.add(m.id);
  }
  return Object.entries(byTactic)
    .map(([name, v]) => ({
      name,
      count: v.count,
      techniqueCount: v.techniques.size,
      techniqueIds: [...v.techniques],
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);
}

function countTimelineMatches(timeline, re) {
  return (timeline || []).filter(
    (ev) => re.test(ev.module || "") || re.test(ev.event || "") || re.test(ev.source || "")
  ).length;
}

/** Card 11 — behavior high/critical on user entities (not process/host paths). */
async function countUnusualUserActivities(range) {
  const gte = rangeToGte(range);
  const resp = await os.search(os.INDICES.detections, {
    size: 0,
    track_total_hits: true,
    query: {
      bool: {
        must: [
          { range: { "@timestamp": { gte, lte: "now" } } },
          term(df, "module", "behavior_analysis"),
          term(df, "entity_type", "user"),
          terms(df, "severity", ["high", "critical"]),
        ],
      },
    },
  });
  return os.hitsTotal(resp);
}

function card(n, title, opts) {
  return {
    id: String(n).padStart(2, "0"),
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
    drillDown: opts.drillDown || null,
  };
}

function buildSecurityKpiCards(bundle) {
  const header = bundle.summary.header;
  const panels = bundle.panels.panels;
  const kpis = bundle.kpis.kpis || [];
  const peers = bundle.peers;

  const eventsSpark = panels.threatTrend?.events || [];
  const alertSpark = alertHourlyFromHeatmap(panels.alertHeatmap);
  const alertSparkUse = alertSpark.some((v) => v > 0) ? alertSpark : eventsSpark;

  const critInc = header.openCriticalIncidents ?? panels.threatTrend?.criticalIncidents ?? 0;
  const openPct = openIncidentPct(header);
  const sev = panels.severityBreakdown || { critical: 0, high: 0, medium: 0, low: 0 };
  const critHigh = (sev.critical || 0) + (sev.high || 0);
  const riskyUsers =
    panels.riskyUserCount ?? panels.riskyUserRoster?.length ?? panels.topRiskyUsers?.length ?? 0;
  const hostRoster = (panels.topHosts || []).map((h) => ({
    name: h.hostname,
    score: Number(h.score) || 0,
    level: String(h.level || "").toLowerCase(),
    ip: h.ip || "",
    reason: h.why || h.signals?.join?.(", ") || "Elevated host risk",
  }));
  const ipRoster = (panels.topRiskyIps || []).map((row) => ({
    name: row.ip,
    score: Number(row.score) || 0,
    level: "",
    reason: row.why || "Elevated IP risk",
  }));
  const userRoster = panels.riskyUserRoster || [];
  const riskyHosts = hostRoster.length || panels.topHosts?.length || 0;
  const mitreTech = mapMitreTechniques(panels);
  const mitreTac = mapMitreTactics(panels);
  const timeline = panels.timeline || [];
  const unusualN = bundle.unusualUserCount ?? 0;
  const rareN = modKpiValue(kpis, "event_rarity", "highRisk") ?? 0;
  const bruteN = panels.bruteForceCount ?? 0;
  const privN = panels.privilegeEscalationCount ?? 0;
  const convBeh = modKpiValue(kpis, "behavior_analysis", "conversion") ?? 0;
  const convPeer = modKpiValue(kpis, "peer_group_analysis", "conversion") ?? 0;
  const convStr = modKpiValue(kpis, "string_comparators", "conversion") ?? 0;
  const convAvg = Math.round(((convBeh + convPeer + convStr) / 3) * 10) / 10;
  const pgMembers = peers?.members ?? 0;
  const pgOutliers = peers?.outliers ?? 0;
  const outlierRate = pgMembers > 0 ? Math.round((pgOutliers / pgMembers) * 1000) / 10 : 0;
  const openInc = header.activeIncidents || 0;
  const closedInc = header.closedIncidents ?? 0;

  const t1 = trendFromHeaderOrSpark(header.criticalAlertsTrendPercent, eventsSpark);
  const t2 = trendFromHeaderOrSpark(null, [openPct, openPct]);
  const tAlerts = trendFromHeaderOrSpark(header.alertsTrendPercent, alertSparkUse);
  const alertFilter = (filter, title, subtitle) => ({
    type: "alerts",
    title,
    subtitle,
    filter,
  });

  return [
    card(1, "Critical Security Incidents", {
      value: critInc,
      unit: "open",
      ...t1,
      status: critInc > 0 ? "critical" : "normal",
      sparkline: eventsSpark.slice(-10),
      visualType: "number-trend",
      drillDown: {
        type: "incidents",
        title: "Critical open incidents",
        subtitle: "tbsiem-incidents-v8 · severity critical · status open",
        filter: { severity: "critical", status: "open" },
      },
    }),
    card(2, "Open vs Closed Incidents", {
      value: openPct,
      displayValue: `${openPct}%`,
      unit: "open",
      change: t2.change,
      trend: openPct > 50 ? "up" : "down",
      status: openPct > 40 ? "warning" : "normal",
      sparkline: [closedInc, openInc],
      visualType: "donut",
      widget: "percentage",
      meta: { open: openInc, closed: closedInc },
      drillDown: {
        type: "incidents",
        title: "Incident posture",
        subtitle: `Open ${openInc} · Closed ${closedInc} · window`,
        filter: {},
      },
    }),
    card(3, "Risky Users", {
      value: riskyUsers,
      unit: "users",
      change: tAlerts.change,
      trend: tAlerts.trend,
      sparkline: alertSparkUse.slice(-10),
      visualType: "score-rank",
      drillDown: {
        type: "users",
        title: "Risky users",
        subtitle: "Users with detections in window · ranked by entity-risk score",
        total: riskyUsers,
        users: userRoster,
      },
    }),
    card(4, "Risky Assets (Hosts)", {
      value: riskyHosts,
      unit: "hosts",
      change: tAlerts.change,
      trend: tAlerts.trend,
      sparkline: alertSparkUse.slice(-10),
      visualType: "score-rank",
      drillDown: {
        type: "hosts",
        title: "Risky hosts",
        subtitle: "Hosts with in-window detections · entity-risk score",
        total: riskyHosts,
        hosts: hostRoster,
      },
    }),
    card(5, "Peer Group Outliers", {
      value: outlierRate,
      displayValue: `${outlierRate}%`,
      unit: "outlier rate",
      change: 6,
      trend: "up",
      status: outlierRate > 5 ? "warning" : "normal",
      sparkline: [outlierRate],
      visualType: "percentage-outliers",
      widget: "percentage",
      meta: { highRisk: pgOutliers, outliers: pgOutliers },
      drillDown: alertFilter(
        { module: "peer_group_analysis", kpiKey: "highRisk" },
        "Peer group outliers",
        `${pgOutliers} outlier(s) across ${pgMembers} peer members`
      ),
    }),
    card(6, "MITRE ATT&CK Techniques", {
      value: mitreTech.length,
      unit: "techniques",
      change: 8,
      trend: "up",
      sparkline: mitreTech.map((m) => m.count).slice(0, 10),
      visualType: "mitre-count",
      tags: mitreTech.slice(0, 3).map((m) => m.techniqueId),
      drillDown: {
        type: "mitre-techniques",
        title: "MITRE ATT&CK techniques",
        subtitle: "Select a technique to view matching alerts",
        techniques: mitreTech,
      },
    }),
    card(7, "Top MITRE Tactics", {
      value: mitreTac.length,
      unit: "tactics",
      change: 14,
      trend: "up",
      sparkline: mitreTac.map((m) => m.count).slice(0, 10),
      visualType: "mitre-count",
      tags: mitreTac.slice(0, 3).map((m) => m.name?.slice(0, 8) || "TA"),
      drillDown: {
        type: "mitre-tactics",
        title: "MITRE tactics",
        subtitle: "Select a tactic to view matching alerts",
        tactics: mitreTac,
      },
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
      drillDown: alertFilter(
        { severities: ["critical", "high"] },
        "High & critical alerts",
        `${critHigh} detections · critical + high severity`
      ),
    }),
    card(9, "Security Alert Trend", {
      value: header.openAlerts ?? 0,
      unit: "alerts",
      ...tAlerts,
      sparkline: alertSparkUse.slice(-12),
      visualType: "line-chart",
      drillDown: alertFilter(
        {},
        "All alerts",
        `${header.openAlerts ?? 0} detections in window`
      ),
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
      drillDown: alertFilter(
        { module: "behavior_analysis", kpiKey: "conversion" },
        "Alert → incident conversion",
        "Behavior module · conversion KPI matches"
      ),
    }),
    card(11, "Unusual User Activities", {
      value: unusualN,
      unit: "high-risk",
      change: 9,
      trend: "up",
      sparkline: alertSparkUse.slice(-8),
      visualType: "timeline",
      drillDown: alertFilter(
        { module: "behavior_analysis", kpiKey: "unusualUsers" },
        "Unusual user activities",
        "Behavior analysis · high/critical · user accounts only"
      ),
    }),
    card(12, "Top Risky IPs", {
      value: ipRoster.length,
      unit: "IPs",
      change: 7,
      trend: "up",
      sparkline: ipRoster.map((ip) => ip.score || 0).slice(0, 10),
      visualType: "score-rank",
      drillDown: {
        type: "ips",
        title: "Risky IPs",
        subtitle: "Source IPs with live detections in window",
        total: ipRoster.length,
        ips: ipRoster,
      },
    }),
    card(13, "High-Risk Rare Events", {
      value: rareN,
      unit: "rare events",
      change: 25,
      trend: "up",
      status: rareN > 0 ? "critical" : "normal",
      sparkline: alertSparkUse.slice(-6),
      visualType: "timeline",
      drillDown: alertFilter(
        { module: "event_rarity", kpiKey: "highRisk", severities: ["critical", "high"] },
        "High-risk rare events",
        `${rareN} detections · event_rarity · critical + high`
      ),
    }),
    card(14, "Brute-Force Attacks", {
      value: bruteN,
      unit: "T1110",
      change: 20,
      trend: "up",
      status: bruteN > 0 ? "critical" : "normal",
      sparkline: alertSparkUse.slice(-10),
      visualType: "number-trend",
      drillDown: alertFilter(
        { module: "behavior_analysis", mitre: "T1110" },
        "Brute-force detections",
        `${bruteN} detections · MITRE T1110 · behavior analysis`
      ),
    }),
    card(15, "Privilege Escalation", {
      value: privN,
      unit: "T1548",
      change: 15,
      trend: "up",
      status: privN > 0 ? "warning" : "normal",
      sparkline: alertSparkUse.slice(-8),
      visualType: "baseline-indicator",
      widget: "gauge",
      drillDown: alertFilter(
        { detector: "privilege" },
        "Privilege escalation",
        `${privN} detections · behavior_privilege_abuse · peer privilege`
      ),
    }),
  ];
}

async function loadSecurityKpiBundle(range) {
  const [summary, panels, kpis, peers, unusualUserCount] = await Promise.all([
    getDashboard(range, "summary"),
    getDashboard(range, "panels"),
    getDashboardKpisList(range),
    listPeerGroups({ range, page: 1, limit: 50 }),
    countUnusualUserActivities(range),
  ]);
  return {
    range,
    generatedAt: summary.generatedAt,
    summary,
    panels,
    kpis,
    peers,
    unusualUserCount,
  };
}

async function getSecurityKpiCards(range) {
  const bundle = await loadSecurityKpiBundle(range);
  const cards = buildSecurityKpiCards(bundle);
  return { range, generatedAt: bundle.generatedAt, cards };
}

async function getSecurityKpiCard(range, cardId) {
  const id = String(cardId || "").padStart(2, "0");
  if (!CARD_IDS.includes(id)) {
    const err = new Error(`Unknown security KPI card: ${cardId}`);
    err.statusCode = 400;
    throw err;
  }
  const { cards, range: r, generatedAt } = await getSecurityKpiCards(range);
  const cardRow = cards.find((c) => c.id === id);
  if (!cardRow) {
    const err = new Error(`Security KPI card not found: ${id}`);
    err.statusCode = 404;
    throw err;
  }
  return { range: r, generatedAt, card: cardRow };
}

module.exports = {
  CARD_IDS,
  loadSecurityKpiBundle,
  getSecurityKpiCards,
  getSecurityKpiCard,
};
