const os = require("./os");
const { getDashboard } = require("./dashboard");
const { listPeerGroups } = require("./peers");
const { rangeToGte, rangeToLte, rangeFields } = require("./modules");
const { det: df, term, terms } = require("./fields");
const { countReviewableDetectionDocs } = require("./alertCounts");
const {
  reviewableDetectionMustNot,
  detectionWindowRange,
  highOnlyDetectionFilter,
} = require("./alertFilters");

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

/** Hidden from v2 dashboard grid — must match Frontend adapter HIDDEN_SECURITY_KPI_IDS */
const HIDDEN_SECURITY_KPI_IDS = new Set(["02", "05", "10"]);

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

function trendFromSpark(spark) {
  const s = (spark || []).map(Number).filter((n) => Number.isFinite(n));
  if (s.length < 2) return { change: 0, trend: "flat" };
  const mid = Math.floor(s.length / 2) || 1;
  const prev = s.slice(0, mid).reduce((a, b) => a + b, 0) / mid;
  const next = s.slice(mid).reduce((a, b) => a + b, 0) / (s.length - mid);
  if (prev === 0 && next === 0) return { change: 0, trend: "flat" };
  if (prev === 0) return { change: next > 0 ? 100 : 0, trend: next > 0 ? "up" : "flat" };
  const change = Math.round(((next - prev) / Math.max(prev, 1e-9)) * 1000) / 10;
  if (!change) return { change: 0, trend: "flat" };
  return { change, trend: change > 0 ? "up" : "down" };
}

/** Live trend only — never invent %. Zero value ⇒ flat. */
function kpiTrend(value, spark, headerPct) {
  if (Number(value) === 0) return { change: 0, trend: "flat" };
  if (headerPct != null && Number.isFinite(Number(headerPct))) {
    const c = Math.round(Number(headerPct) * 10) / 10;
    if (!c) return { change: 0, trend: "flat" };
    return { change: c, trend: c > 0 ? "up" : "down" };
  }
  return trendFromSpark(spark);
}

function trendFromHeaderOrSpark(headerPct, spark) {
  return kpiTrend(1, spark, headerPct);
}

function modKpiValue(kpis, moduleId, key) {
  const row = (kpis || []).find((k) => k.module === moduleId && k.kpiKey === key);
  return row != null ? Number(row.value) : null;
}

function mapMitreTechniques(panels) {
  const rows = panels?.mitreTechniquesAll?.length
    ? panels.mitreTechniquesAll
    : panels?.mitre || [];
  return rows.map((m) => ({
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

function highOnlyFromPanels(panels) {
  const sev = panels?.severityBreakdown || {};
  return Number(sev.high) || 0;
}

function countTimelineMatches(timeline, re) {
  return (timeline || []).filter(
    (ev) => re.test(ev.module || "") || re.test(ev.event || "") || re.test(ev.source || "")
  ).length;
}

/** Card 11 — behavior + peer_group on user entities. */
async function countUnusualUserActivities(range) {
  const gte = rangeToGte(range);
  const lte = rangeToLte(range);
  const resp = await os.search(os.INDICES.detections, {
    size: 0,
    track_total_hits: true,
    query: {
      bool: {
        must: [
          detectionWindowRange(gte, lte),
          terms(df, "module", ["behavior_analysis", "peer_group_analysis"]),
          term(df, "entity_type", "user"),
        ],
        must_not: reviewableDetectionMustNot(),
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
    description: opts.description || "",
    value: opts.value,
    displayValue: opts.displayValue,
    unit: opts.unit || "",
    change: opts.change ?? 0,
    trend: opts.trend ?? "flat",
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

  const sev = panels.severityBreakdown || { critical: 0, high: 0, medium: 0, low: 0 };
  const highOpen = bundle.highHero?.highAlerts ?? highOnlyFromPanels(panels);
  const openPct = openIncidentPct(header);
  const riskyUsers = panels.riskyUserCount ?? 0;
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
  const riskyHosts = panels.riskyHostCount ?? hostRoster.length ?? 0;
  const mitreTechAll = mapMitreTechniques(panels);
  const mitreTechTop = (panels?.mitre || []).map((m) => ({
    techniqueId: m.id,
    name: m.name,
    count: m.count,
    tactic: m.tactic,
  }));
  const mitreTaggedTotal =
    panels.mitreTaggedTotal ??
    mitreTechAll.reduce((s, m) => s + (Number(m.count) || 0), 0);
  const mitreTac = mapMitreTactics(panels);
  const mitreTacticTotal =
    panels.mitreTacticTaggedTotal ??
    mitreTac.reduce((s, t) => s + (Number(t.count) || 0), 0);
  const timeline = panels.timeline || [];
  const unusualN = bundle.unusualUserCount ?? 0;
  const rareN = panels.highRiskRareEventTotal ?? 0;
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

  const t1 = kpiTrend(highOpen, eventsSpark, bundle.highHero?.highAlertsTrendPercent);
  const totalAlerts =
    panels.threatTrend?.totalEvents ?? header.totalAlerts ?? header.openAlerts ?? 0;
  const tAlerts = kpiTrend(totalAlerts, alertSparkUse, header.alertsTrendPercent);
  const mitreTechSpark = mitreTechTop.map((m) => m.count).slice(0, 10);
  const mitreTacSpark = mitreTac.map((m) => m.count).slice(0, 10);
  const ipSpark = ipRoster.map((ip) => ip.score || 0).slice(0, 10);
  const tPeer = kpiTrend(outlierRate, [0, outlierRate]);
  const tMitreTech = kpiTrend(mitreTaggedTotal, mitreTechSpark);
  const tMitreTac = kpiTrend(mitreTacticTotal, mitreTacSpark);
  const critHigh = (sev.critical || 0) + (sev.high || 0);
  const tSev = kpiTrend(critHigh, [sev.critical, sev.high, sev.medium, sev.low]);
  const tConv = kpiTrend(convAvg, [convBeh, convPeer, convStr]);
  const tUnusual = kpiTrend(unusualN, alertSparkUse.slice(-8));
  const tIps = kpiTrend(ipRoster.length, ipSpark);
  const tRare = kpiTrend(rareN, rareN > 0 ? alertSparkUse.slice(-6) : []);
  const tBrute = kpiTrend(bruteN, alertSparkUse.slice(-10));
  const tPriv = kpiTrend(privN, alertSparkUse.slice(-8));
  const alertFilter = (filter, title, subtitle) => ({
    type: "alerts",
    title,
    subtitle,
    filter,
  });

  return [
    card(1, "High Severity Alerts", {
      description: "Detections in the selected window with stored severity high.",
      value: highOpen,
      unit: "alerts",
      ...t1,
      status: highOpen > 0 ? "warning" : "normal",
      sparkline: eventsSpark.slice(-10),
      visualType: "number-trend",
      drillDown:
        bundle.highHero?.drillDown ||
        alertFilter({ severity: "high" }, "High Alerts", "High severity only"),
    }),
    card(2, "Open vs Closed Incidents", {
      description: "Share of incidents in the window that are still open (not yet closed by an analyst).",
      value: openPct,
      displayValue: `${openPct}%`,
      unit: "open",
      ...kpiTrend(openPct, [closedInc, openInc]),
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
      description: "User accounts with entity-risk score ≥ 30 and last_seen in the selected window.",
      value: riskyUsers,
      unit: "users",
      ...kpiTrend(riskyUsers, alertSparkUse.slice(-10), header.alertsTrendPercent),
      sparkline: alertSparkUse.slice(-10),
      visualType: "score-rank",
      drillDown: {
        type: "users",
        title: "Risky users",
        subtitle: "Entity-risk score ≥ 30 · last_seen in window",
        total: riskyUsers,
        pageSize: 50,
        users: userRoster,
      },
    }),
    card(4, "Risky Assets (Hosts)", {
      description: "Hosts with entity-risk score ≥ 30 and last_seen in the selected window (top 10).",
      value: riskyHosts,
      unit: "hosts",
      ...kpiTrend(riskyHosts, alertSparkUse.slice(-10), header.alertsTrendPercent),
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
    /* Peer Group Outliers — temporarily hidden
    card(5, "Peer Group Outliers", {
      description: "Share of peer-group members whose behavior deviates from their peer baseline.",
      value: outlierRate,
      displayValue: `${outlierRate}%`,
      unit: "outlier rate",
      ...tPeer,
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
    */
    card(6, "MITRE ATT&CK Techniques", {
      description: "Detections in the selected window tagged with a MITRE ATT&CK technique, grouped by technique. Each detection is counted once.",
      value: mitreTaggedTotal,
      displayValue: String(mitreTaggedTotal),
      unit: "tagged alerts",
      ...tMitreTech,
      meta: { uniqueTechniques: mitreTechAll.length },
      sparkline: mitreTechSpark,
      visualType: "mitre-count",
      tags: mitreTechTop.slice(0, 3).map((m) => m.techniqueId),
      drillDown: {
        type: "mitre-techniques",
        title: "MITRE ATT&CK techniques",
        subtitle: `${mitreTechAll.length} technique${mitreTechAll.length === 1 ? "" : "s"} in window`,
        techniques: mitreTechAll,
      },
    }),
    card(7, "Top MITRE Tactics", {
      description: "Detections in the selected window tagged with MITRE ATT&CK, grouped by tactic (the attacker's goal). Each detection is counted once.",
      value: mitreTacticTotal,
      displayValue: String(mitreTacticTotal),
      unit: "tagged alerts",
      ...tMitreTac,
      meta: { uniqueTactics: mitreTac.length },
      sparkline: mitreTacSpark,
      visualType: "mitre-count",
      tags: mitreTac.slice(0, 3).map((m) => m.name?.slice(0, 8) || "TA"),
      drillDown: {
        type: "mitre-tactics",
        title: "MITRE tactics",
        subtitle: `${mitreTac.length} tactic${mitreTac.length === 1 ? "" : "s"} in window`,
        tactics: mitreTac,
      },
    }),
    card(8, "Alert Severity Distribution", {
      description: "Critical and high severity detections in the selected window.",
      value: critHigh,
      displayValue: String(critHigh),
      unit: "alerts",
      ...tSev,
      status: critHigh > 0 ? "warning" : "normal",
      sparkline: [sev.critical, sev.high, sev.medium, sev.low],
      visualType: "severity-bars",
      meta: sev,
      drillDown: alertFilter(
        { severities: ["critical", "high"] },
        "Critical and high alerts",
        `${critHigh} detections · critical + high`
      ),
    }),
    card(9, "Security Alert Trend", {
      description: "All detections in the selected window.",
      value: totalAlerts,
      unit: "alerts",
      ...tAlerts,
      sparkline: alertSparkUse.slice(-12),
      visualType: "line-chart",
      drillDown: alertFilter(
        {},
        "All alerts",
        `${totalAlerts} detections in window`
      ),
    }),
    card(10, "Alert → Incident Conversion", {
      description: "Average percentage of alerts that became incidents (or were confirmed true positive) across behavior, peer-group and string-comparator modules.",
      value: convAvg,
      displayValue: `${convAvg}%`,
      unit: "conversion",
      ...tConv,
      status: convAvg > 0 ? "warning" : "normal",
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
      description: "High or critical behavior-analysis detections on user accounts in the selected window, such as logins at unusual times or abnormal volumes.",
      value: unusualN,
      unit: "high-risk",
      ...tUnusual,
      sparkline: alertSparkUse.slice(-8),
      visualType: "timeline",
      drillDown: alertFilter(
        { kpiKey: "unusualUsers" },
        "Unusual user activities",
        "Behavior + peer group · user accounts only"
      ),
    }),
    card(12, "Top Risky IPs", {
      description: "IPs with entity-risk score ≥ 30 and activity in the selected window (top 10).",
      value: panels.riskyIpCount ?? ipRoster.length,
      unit: "IPs",
      ...tIps,
      sparkline: ipSpark,
      visualType: "score-rank",
      drillDown: {
        type: "ips",
        title: "Risky IPs",
        subtitle: "Entity-risk score ≥ 30 · last_seen in window",
        total: panels.riskyIpCount ?? ipRoster.length,
        pageSize: 50,
        ips: ipRoster,
      },
    }),
    card(13, "High-Risk Rare Events", {
      description: "Critical or high severity event-rarity detections in the selected window: activity rarely or never seen before for that entity.",
      value: rareN,
      unit: "rare events",
      ...tRare,
      status: rareN > 0 ? "critical" : "normal",
      sparkline: rareN > 0 ? alertSparkUse.slice(-6) : [],
      visualType: "timeline",
      drillDown: alertFilter(
        { module: "event_rarity", severity: "high" },
        "High-risk rare events",
        `${rareN} detections · event_rarity · high severity`
      ),
    }),
    card(14, "Brute-Force Attacks", {
      description: "Detections from brute-force and credential-stuffing detectors in the selected window.",
      value: bruteN,
      unit: "T1110",
      ...tBrute,
      status: bruteN > 0 ? "critical" : "normal",
      sparkline: bruteN > 0 ? alertSparkUse.slice(-10) : [],
      visualType: "number-trend",
      drillDown: alertFilter(
        { detector: "bruteforce" },
        "Brute-force detections",
        `${bruteN} detections · auth-failure / credential-stuffing detectors`
      ),
    }),
    card(15, "Privilege Escalation", {
      description: "Detections in the selected window tagged with MITRE tactic privilege-escalation.",
      value: privN,
      unit: "T1548",
      ...tPriv,
      status: privN > 0 ? "warning" : "normal",
      sparkline: privN > 0 ? alertSparkUse.slice(-8) : [],
      visualType: "number-trend",
      drillDown: alertFilter(
        { mitre: "privilege-escalation" },
        "Privilege escalation",
        `${privN} detections · MITRE privilege-escalation tactic`
      ),
    }),
  ];
}

async function loadSecurityKpiBundle(range) {
  const gte = rangeToGte(range);
  const lte = rangeToLte(range);
  const timeQuery = detectionWindowRange(gte, lte);
  const [dash, peers, unusualUserCount, highCount] = await Promise.all([
    getDashboard(range, "full"),
    listPeerGroups({ range, page: 1, limit: 50 }),
    countUnusualUserActivities(range),
    countReviewableDetectionDocs([timeQuery, highOnlyDetectionFilter()]),
  ]);
  return {
    range,
    generatedAt: dash.generatedAt,
    summary: { header: dash.header, generatedAt: dash.generatedAt, ...rangeFields(range) },
    panels: { panels: dash.panels },
    kpis: { kpis: dash.kpis || [] },
    peers,
    unusualUserCount,
    highHero: {
      highAlerts: highCount,
      drillDown: {
        type: "alerts",
        title: "High Alerts",
        subtitle: "High severity only",
        filter: { severity: "high" },
      },
    },
  };
}

async function getSecurityKpiCards(range) {
  const bundle = await loadSecurityKpiBundle(range);
  const cards = buildSecurityKpiCards(bundle).filter((c) => !HIDDEN_SECURITY_KPI_IDS.has(c.id));
  return { ...rangeFields(range), generatedAt: bundle.generatedAt, cards };
}

async function getSecurityKpiCard(range, cardId) {
  const id = String(cardId || "").padStart(2, "0");
  if (!CARD_IDS.includes(id)) {
    const err = new Error(`Unknown security KPI card: ${cardId}`);
    err.statusCode = 400;
    throw err;
  }
  if (HIDDEN_SECURITY_KPI_IDS.has(id)) {
    const err = new Error(`Security KPI card not found: ${id}`);
    err.statusCode = 404;
    throw err;
  }
  const { cards, range: r, generatedAt } = await getSecurityKpiCards(range);
  const cardRow = cards.find((c) => c.id === id);
  if (!cardRow) {
    const err = new Error(`Security KPI card not found: ${id}`);
    err.statusCode = 404;
    throw err;
  }
  return { ...rangeFields(r), generatedAt, card: cardRow };
}

module.exports = {
  CARD_IDS,
  HIDDEN_SECURITY_KPI_IDS,
  loadSecurityKpiBundle,
  getSecurityKpiCards,
  getSecurityKpiCard,
};
