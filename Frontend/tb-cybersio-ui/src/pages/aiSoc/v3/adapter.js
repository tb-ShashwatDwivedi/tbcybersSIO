import {
  mapAlert,
  recentStripFromWindow,
  recentAlertWindowMinutes,
  recentAlertDisplayLimit,
  filterVisibleRecentAlerts,
  filterAlertsByRecentMinutes,
  buildPanelData as buildPanelDataV2,
  buildAiSummary as buildAiSummaryV2,
  heroStats,
  drawerDescription,
  isHiddenAlertModule,
  mapVulnSummaryToKpi,
  mergeUnusualRows,
} from '../v2/adapter';

export {
  mapAlert,
  recentStripFromWindow,
  recentAlertWindowMinutes,
  recentAlertDisplayLimit,
  filterVisibleRecentAlerts,
  filterAlertsByRecentMinutes,
  heroStats,
  drawerDescription,
  isHiddenAlertModule,
  mapVulnSummaryToKpi,
  mergeUnusualRows,
};

function roundScore(n) {
  return Math.round(Number(n) * 10) / 10;
}

/** Detection Summary card — prefer aisoc3 `/detection-summary` when present. */
export function buildAiSummary(data, alerts) {
  const base = buildAiSummaryV2(data, alerts);
  const ds = data?.panels?.detectionSummary;
  if (!ds || typeof ds !== 'object') return base;
  const accuracy =
    ds.highConfidenceRate != null ? Number(ds.highConfidenceRate) : base.accuracy;
  return {
    ...base,
    accuracy,
    highSevShare:
      ds.highSevShare != null ? Number(ds.highSevShare) : base.highSevShare,
    accuracyLabel: ds.accuracyLabel || base.accuracyLabel,
  };
}

function formatTacticName(slug) {
  return String(slug || '')
    .split('-')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

/** Detection modules / detectors that raised entity-risk (not attack type). */
function entityRiskModules(row) {
  const mods = row.modules || [];
  const detectors = row.detectors_triggered || [];
  const text = mods.length ? mods.join(', ') : detectors.join(', ');
  return text || '—';
}

/** v3 panels — map only fields aisoc3 entity-risk + detection APIs return. */
export function buildPanelData(data, alerts, peerGroups, liveAlerts = []) {
  const base = buildPanelDataV2(data, alerts, peerGroups, liveAlerts);
  if (!base) return null;

  const users = (data.panels?.topRiskyUsers || []).map((u, i) => ({
    id: u.name || `u${i}`,
    name: u.name,
    score: roundScore(u.score),
    riskLevel: u.level || undefined,
    modules: entityRiskModules(u),
  }));

  const hosts = (data.panels?.topHosts || []).map((h, i) => ({
    id: h.hostname || `h${i}`,
    hostname: h.hostname,
    score: roundScore(h.score),
    riskLevel: h.level || undefined,
    modules: entityRiskModules(h),
  }));

  const ips = (data.panels?.topRiskyIps || []).map((ip, i) => ({
    id: ip.ip || `ip${i}`,
    ip: ip.ip,
    score: roundScore(ip.score),
    riskLevel: ip.level || undefined,
    modules: entityRiskModules(ip),
  }));

  const mitreTechniques = (data.panels?.mitre || []).map((m, i) => ({
    id: `m${i}`,
    techniqueId: m.id,
    name: m.name && m.name !== m.id ? m.name : '',
    count: m.count,
    tactic: m.tactic,
  }));

  const mitreTactics = (data.panels?.mitreByTactic || []).map((t, i) => ({
    id: `t${i}`,
    name: formatTacticName(t.name),
    rawName: t.name,
    count: t.count,
    techniqueCount: t.techniqueCount,
    techniqueIds: t.techniqueIds || [],
  }));

  return {
    ...base,
    riskyUsers: users,
    riskyUserRoster: users,
    riskyHosts: hosts,
    riskyIPs: ips,
    mitreTechniques,
    mitreTactics,
    highRiskRareEventTotal: data.panels?.highRiskRareEventTotal ?? null,
    bruteForceCount: data.panels?.bruteForceCount ?? 0,
    privilegeEscalationCount: data.panels?.privilegeEscalationCount ?? 0,
    riskyHostCount: data.panels?.riskyHostCount ?? 0,
    riskyIpCount: data.panels?.riskyIpCount ?? 0,
  };
}

function card(id, title, opts) {
  return {
    id: String(id).padStart(2, '0'),
    sourceNumber: String(id).padStart(2, '0'),
    number: String(id).padStart(2, '0'),
    title,
    description: opts.description || '',
    value: opts.value ?? 0,
    displayValue: opts.displayValue,
    unit: opts.unit || '',
    change: 0,
    trend: 'flat',
    status: opts.status ?? (Number(opts.value) > 0 ? 'warning' : 'normal'),
    sparkline: opts.sparkline || [0],
    footer: 'See what fired',
    visualType: opts.visualType || 'number-trend',
    widget: opts.widget,
    meta: opts.meta,
    tags: opts.tags,
    bars: opts.bars,
    drillDown: opts.drillDown || null,
    module: opts.module,
    kpiKey: opts.kpiKey,
  };
}

const alertDrill = (filter, title, subtitle) => ({
  type: 'alerts',
  title,
  subtitle,
  filter,
});

/** Build Security KPI cards purely from aisoc3 bundle (no v2 security-kpis). */
export function buildSecurityKpisFromV3(bundle) {
  if (!bundle) return [];
  const n = (v) => Number(v) || 0;
  const crit = n(bundle.criticalAlerts);
  const high = n(bundle.highAlerts);
  const critHigh = crit + high;

  const cards = [
    card(1, 'High Severity Alerts', {
      description: 'Detections in the selected window with stored severity high.',
      value: high,
      unit: 'alerts',
      status: high > 0 ? 'warning' : 'normal',
      drillDown: alertDrill({ severity: 'high' }, 'High Alerts', 'High severity only'),
    }),
    card(3, 'Risky Users', {
      description: 'User accounts with entity-risk score ≥ 30 and last_seen in the selected window.',
      value: n(bundle.riskyUsers),
      unit: 'users',
      visualType: 'score-rank',
      drillDown: { type: 'users', title: 'Risky users', subtitle: 'Entity-risk score ≥ 30', total: n(bundle.riskyUsers) },
    }),
    card(4, 'Risky Assets (Hosts)', {
      description: 'Hosts with entity-risk score ≥ 30 and last_seen in the selected window.',
      value: n(bundle.riskyHosts),
      unit: 'hosts',
      visualType: 'score-rank',
      drillDown: { type: 'hosts', title: 'Risky hosts', subtitle: 'Entity-risk score ≥ 30', total: n(bundle.riskyHosts) },
    }),
    card(6, 'MITRE ATT&CK Techniques', {
      description: 'Detections tagged with a MITRE ATT&CK technique in the selected window.',
      value: n(bundle.mitreTechniques?.taggedAlerts),
      displayValue: String(n(bundle.mitreTechniques?.taggedAlerts)),
      unit: 'tagged alerts',
      visualType: 'mitre-count',
      meta: { uniqueTechniques: bundle.mitreTechniques?.distinctTechniques ?? 0 },
      tags: (bundle.mitreTechniques?.techniques || []).slice(0, 3).map((t) => t.techniqueId),
      drillDown: {
        type: 'mitre-techniques',
        title: 'MITRE ATT&CK techniques',
        techniques: bundle.mitreTechniques?.techniques || [],
      },
    }),
    card(7, 'Top MITRE Tactics', {
      description: 'Detections tagged with MITRE ATT&CK, grouped by tactic.',
      value: n(bundle.mitreTactics?.taggedAlerts),
      displayValue: String(n(bundle.mitreTactics?.taggedAlerts)),
      unit: 'tagged alerts',
      visualType: 'mitre-count',
      meta: { uniqueTactics: bundle.mitreTactics?.distinctTactics ?? 0 },
      tags: (bundle.mitreTactics?.tactics || []).slice(0, 3).map((t) => t.name?.slice(0, 8)),
      drillDown: {
        type: 'mitre-tactics',
        title: 'MITRE tactics',
        tactics: bundle.mitreTactics?.tactics || [],
      },
    }),
    card(8, 'Alert Severity Distribution', {
      description: 'Critical and high severity detections in the selected window.',
      value: critHigh,
      displayValue: String(critHigh),
      unit: 'alerts',
      status: critHigh > 0 ? 'warning' : 'normal',
      visualType: 'severity-bars',
      meta: {
        critical: crit,
        high,
        medium: n(bundle.mediumAlerts),
        low: n(bundle.lowAlerts),
        informational: n(bundle.informationalAlerts),
      },
      drillDown: alertDrill({ severities: ['critical', 'high'] }, 'Critical and high alerts', `${critHigh} detections`),
    }),
    card(9, 'Security Alert Trend', {
      description: 'All detections in the selected window.',
      value: n(bundle.securityAlertTrend?.totalEvents) || n(bundle.totalAlerts),
      unit: 'alerts',
      visualType: 'line-chart',
      sparkline: (bundle.securityAlertTrend?.events || []).slice(-12),
      drillDown: alertDrill(
        {},
        'All alerts',
        `${n(bundle.securityAlertTrend?.totalEvents) || n(bundle.totalAlerts)} detections in window`
      ),
    }),
    card(11, 'Unusual User Activities', {
      description: 'Behavior-analysis detections on user accounts in the selected window.',
      value: n(bundle.unusualUsers),
      unit: 'high-risk',
      visualType: 'timeline',
      kpiKey: 'unusualUsers',
      drillDown: {
        type: 'unusual-users',
        title: 'Unusual user activities',
        subtitle: 'Behavior + peer group · users',
        filter: { kpiKey: 'unusualUsers' },
      },
    }),
    card(12, 'Top Risky IPs', {
      description: 'IPs with entity-risk score ≥ 30 and activity in the selected window.',
      value: n(bundle.riskyIps),
      unit: 'IPs',
      visualType: 'score-rank',
      drillDown: { type: 'ips', title: 'Risky IPs', subtitle: 'Entity-risk score ≥ 30', total: n(bundle.riskyIps) },
    }),
    card(13, 'High-Risk Rare Events', {
      description: 'Critical or high severity event-rarity detections in the selected window.',
      value: n(bundle.rareEvents),
      unit: 'rare events',
      status: n(bundle.rareEvents) > 0 ? 'critical' : 'normal',
      visualType: 'timeline',
      drillDown: alertDrill({ module: 'event_rarity', severity: 'high' }, 'High-risk rare events', 'event_rarity · high'),
    }),
    card(14, 'Brute-Force Attacks', {
      description: 'Detections from brute-force and credential-stuffing detectors.',
      value: n(bundle.bruteForce),
      unit: 'T1110',
      status: n(bundle.bruteForce) > 0 ? 'critical' : 'normal',
      drillDown: alertDrill({ detector: 'bruteforce' }, 'Brute-force detections', 'Auth-failure detectors'),
    }),
    card(15, 'Privilege Escalation', {
      description: 'Detections tagged with MITRE tactic privilege-escalation.',
      value: n(bundle.privilegeEscalation),
      unit: 'T1548',
      drillDown: alertDrill({ mitre: 'privilege-escalation' }, 'Privilege escalation', 'MITRE privilege-escalation'),
    }),
  ];

  return cards.map((c, i) => ({
    ...c,
    number: String(i + 1).padStart(2, '0'),
  }));
}
