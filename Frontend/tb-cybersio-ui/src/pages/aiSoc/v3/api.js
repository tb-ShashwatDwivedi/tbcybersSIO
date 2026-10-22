import { getData, postData, buildBackendSseUrl } from '../../../components/api/fetchApi';
import { recentAlertDisplayLimit, recentAlertWindowMinutes } from '../v2/adapter';

const V3_PREFIX = '/ai-soc/v3';
const V2_PREFIX = '/ai-soc/v2';

function v3Url(path) {
  return `${V3_PREFIX}${path.startsWith('/') ? path : `/${path}`}`;
}

function cleanParams(params = {}) {
  const out = {};
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '') continue;
    if (typeof v === 'boolean') {
      out[k] = v ? '1' : '0';
      continue;
    }
    out[k] = v;
  }
  return out;
}

export function aisocErrorFromBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  if (body.success === true || body.data != null) return null;
  const message = typeof body.message === 'string' && body.message
    ? body.message
    : typeof body.error === 'string'
      ? body.error
      : '';
  if (!message || (!body.code && !body.error)) return null;
  const err = new Error(message);
  if (body.code) err.code = body.code;
  return err;
}

async function callAisoc(run) {
  try {
    const raw = await run();
    const parsed = aisocErrorFromBody(raw);
    if (parsed) throw parsed;
    return raw;
  } catch (err) {
    const parsed = aisocErrorFromBody(err?.response?.data);
    if (parsed) throw parsed;
    throw err;
  }
}

async function getV3(path, params = {}) {
  const raw = await callAisoc(() => getData(v3Url(path), cleanParams(params)));
  if (raw == null) return null;
  if (raw.success === false) {
    throw new Error(raw.message || raw.error || 'Request failed');
  }
  return raw;
}

async function jsonV3(path, params = {}) {
  const raw = await getV3(path, params);
  if (raw == null) return null;
  if (typeof raw === 'object' && !Array.isArray(raw) && 'data' in raw && ('success' in raw || 'pagination' in raw || 'message' in raw)) {
    return raw.data;
  }
  return raw;
}

/** v2 EPS stream — no v3 equivalent. */
export async function openSearchIndexingStreamUrl() {
  return buildBackendSseUrl(`${V2_PREFIX}/api/metrics/opensearch-indexing/stream`);
}

/** aisoc3 APIs accept `date_from` and `date_to` only. */
export function exactWindow(range) {
  if (range && typeof range === 'object') {
    const date_from = range.date_from || range.from;
    const date_to = range.date_to || range.to;
    if (date_from && date_to) {
      return { date_from, date_to };
    }
  }
  const hours = range === '30d' ? 30 * 24 : range === '7d' ? 7 * 24 : 24;
  const date_to = new Date();
  const date_from = new Date(date_to.getTime() - hours * 3600000);
  return {
    date_from: date_from.toISOString(),
    date_to: date_to.toISOString(),
  };
}

export function windowPreset(range) {
  if (range && typeof range === 'object' && range.timeRange) return range.timeRange;
  return typeof range === 'string' && range ? range : '24h';
}

function toV3Page(page) {
  return Math.max(0, (Number(page) || 1) - 1);
}

/** aisoc3 drilldowns take a single `severity` query param — not `severities`. */
function v3SeverityParam(opts = {}) {
  const direct = String(opts.severity || '').trim().toLowerCase();
  if (direct) return { severity: direct };
  const sevs = Array.isArray(opts.severities)
    ? opts.severities.map((s) => String(s).toLowerCase()).filter(Boolean)
    : [];
  if (sevs.length) return { severity: sevs.join(',') };
  return {};
}

function v2Pagination(pagination, items, page1Based, limit) {
  const rawTotal = pagination?.total;
  const total =
    rawTotal != null && Number.isFinite(Number(rawTotal))
      ? Number(rawTotal)
      : items.length;
  const totalPages = Math.max(
    1,
    Number(pagination?.totalPages) || Math.ceil(total / limit) || 1,
  );
  return {
    page: page1Based,
    limit,
    total,
    totalPages,
    pit_id: pagination?.pit_id ?? null,
    search_after: pagination?.search_after ?? null,
  };
}

function drilldownWindow(range, opts = {}) {
  if (opts.date_from && opts.date_to) {
    return { date_from: opts.date_from, date_to: opts.date_to };
  }
  const recentM = Number(opts.recentMinutes);
  if (Number.isFinite(recentM) && recentM > 0) {
    return { recentMinutes: String(recentM) };
  }
  return exactWindow(range);
}

async function modelDrilldown(range, opts = {}) {
  const page = toV3Page(opts.page);
  const limit = opts.limit ?? 50;
  const entityValue = opts.entity || opts.entity_value;
  const body = await getV3('/model-based-active-alert/drilldown', {
    ...drilldownWindow(range, opts),
    page: String(page),
    limit: String(limit),
    ...(opts.pit_id && opts.search_after
      ? { pit_id: opts.pit_id, search_after: opts.search_after }
      : {}),
    ...v3SeverityParam(opts),
    ...(opts.detector ? { detector_name: opts.detector } : {}),
    ...(opts.searchQuery ? { searchQuery: opts.searchQuery } : {}),
    ...(entityValue
      ? {
          entity_value: entityValue,
          entity_type:
            opts.entity_type ||
            (opts.entityType === 'host' || opts.entityType === 'ip'
              ? opts.entityType
              : 'user'),
        }
      : {}),
  });
  const items = Array.isArray(body?.data) ? body.data : [];
  return { items, pagination: v2Pagination(body?.pagination, items, page + 1, limit) };
}

async function riskyDrilldown(range, entityType, opts = {}) {
  const page = toV3Page(opts.page);
  const limit = opts.limit ?? 50;
  const body = await getV3('/risky/drilldown', {
    ...exactWindow(range),
    page: String(page),
    limit: String(limit),
    entity_type: entityType,
  });
  const items = Array.isArray(body?.data) ? body.data : [];
  return { items, pagination: v2Pagination(body?.pagination, items, page + 1, limit) };
}

function normalizeMitreTechniques(value) {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value.map((x) => String(x || '').trim()).filter(Boolean);
  }
  return String(value)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function isUnusualUsersDrill(opts = {}) {
  const kpiKey = String(opts.kpiKey || '').toLowerCase();
  const mod = String(opts.module || '').toLowerCase();
  return (
    kpiKey === 'unusualusers' ||
    kpiKey === 'unusual-users' ||
    mod === 'behavior_analysis' ||
    mod === 'peer_group_analysis'
  );
}

async function unusualUserActivitiesDrilldown(range, opts = {}) {
  const page = toV3Page(opts.page);
  const limit = opts.limit ?? 50;
  const mod = String(opts.module || '').toLowerCase();
  const body = await getV3('/unusual-user-activities/drilldown', {
    ...exactWindow(range),
    page: String(page),
    limit: String(limit),
    ...(mod ? { module: mod } : {}),
    ...v3SeverityParam(opts),
    ...(opts.detector ? { detector_name: opts.detector } : {}),
  });
  const items = Array.isArray(body?.data) ? body.data : [];
  return { items, pagination: v2Pagination(body?.pagination, items, page + 1, limit) };
}

function pickDrilldown(range, opts) {
  const mod = String(opts.module || '').toLowerCase();
  const detector = String(opts.detector || '').toLowerCase();
  const mitre = String(opts.mitre || '').trim();
  const mitreLower = mitre.toLowerCase();
  const mitreTechs = normalizeMitreTechniques(opts.mitreTechniques);
  const kpiKey = String(opts.kpiKey || '').toLowerCase();

  if (isUnusualUsersDrill(opts)) {
    return unusualUserActivitiesDrilldown(range, opts);
  }

  if (mod === 'event_rarity' || kpiKey.includes('rare')) {
    const page = toV3Page(opts.page);
    const limit = opts.limit ?? 50;
    const sev = v3SeverityParam(opts).severity || 'high';
    return getV3('/high-risk-rare-events/drilldown', {
      ...drilldownWindow(range, opts),
      page: String(page),
      limit: String(limit),
      severity: sev,
      ...(opts.detector ? { detector_name: opts.detector } : {}),
    }).then((body) => {
      const items = Array.isArray(body?.data) ? body.data : [];
      return { items, pagination: v2Pagination(body?.pagination, items, page + 1, limit) };
    });
  }

  if (detector.includes('brute') || detector === 'bruteforce') {
    const page = toV3Page(opts.page);
    const limit = opts.limit ?? 50;
    return getV3('/brute-force-detections/drilldown', {
      ...drilldownWindow(range, opts),
      page: String(page),
      limit: String(limit),
      ...v3SeverityParam(opts),
    }).then((body) => {
      const items = Array.isArray(body?.data) ? body.data : [];
      return { items, pagination: v2Pagination(body?.pagination, items, page + 1, limit) };
    });
  }

  if (mitreTechs.length && !mitre) {
    const page = toV3Page(opts.page);
    const limit = opts.limit ?? 50;
    return getV3('/mitre-techniques/drilldown', {
      ...drilldownWindow(range, opts),
      page: String(page),
      limit: String(limit),
      mitreTechniques: mitreTechs.join(','),
      ...v3SeverityParam(opts),
      ...(opts.detector ? { detector_name: opts.detector } : {}),
    }).then((body) => {
      const items = Array.isArray(body?.data) ? body.data : [];
      return { items, pagination: v2Pagination(body?.pagination, items, page + 1, limit) };
    });
  }

  if (mitre && !mitreLower.includes('privilege')) {
    const page = toV3Page(opts.page);
    const limit = opts.limit ?? 50;
    return getV3('/mitre-tactics/drilldown', {
      ...drilldownWindow(range, opts),
      page: String(page),
      limit: String(limit),
      mitre,
      ...(mitreTechs.length ? { mitreTechniques: mitreTechs.join(',') } : {}),
      ...v3SeverityParam(opts),
      ...(opts.detector ? { detector_name: opts.detector } : {}),
    }).then((body) => {
      const items = Array.isArray(body?.data) ? body.data : [];
      return { items, pagination: v2Pagination(body?.pagination, items, page + 1, limit) };
    });
  }

  if (mitreLower.includes('privilege')) {
    const page = toV3Page(opts.page);
    const limit = opts.limit ?? 50;
    return getV3('/privilege-escalation/drilldown', {
      ...drilldownWindow(range, opts),
      page: String(page),
      limit: String(limit),
      ...v3SeverityParam(opts),
      ...(opts.detector ? { detector_name: opts.detector } : {}),
    }).then((body) => {
      const items = Array.isArray(body?.data) ? body.data : [];
      return { items, pagination: v2Pagination(body?.pagination, items, page + 1, limit) };
    });
  }

  return modelDrilldown(range, opts);
}

function settled(result) {
  return result.status === 'fulfilled' ? result.value : null;
}

function buildTrendChartFromAlerts(alerts, range) {
  const win = exactWindow(range);
  const from = Date.parse(win.date_from);
  const to = Date.parse(win.date_to);
  if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) return [];

  const span = to - from;
  const multiDay = span > 36 * 3600000;
  const bucketMs = multiDay ? 86400000 : 3600000;
  const numBuckets = Math.max(2, Math.min(multiDay ? 30 : 24, Math.ceil(span / bucketMs)));
  const counts = Array(numBuckets).fill(0);

  for (const a of alerts || []) {
    const t = Date.parse(a.time);
    if (!Number.isFinite(t) || t < from || t > to) continue;
    const idx = Math.min(numBuckets - 1, Math.floor((t - from) / bucketMs));
    counts[idx] += 1;
  }

  return counts.map((count, i) => ({ count, t: from + i * bucketMs }));
}

/** Latest model-based active alerts in the last 15 minutes (newest first). */
export async function fetchRecentModelAlerts(range, limit = recentAlertDisplayLimit) {
  const { items } = await modelDrilldown(range, {
    page: 1,
    limit,
    recentMinutes: recentAlertWindowMinutes,
  });
  return items;
}

/** Parallel v3 fetches for KPI cards + synthetic dashboard. */
export async function fetchV3DashboardBundle(range) {
  const win = exactWindow(range);
  const [
    totalAlerts,
    highAlerts,
    criticalAlerts,
    mediumAlerts,
    lowAlerts,
    informationalAlerts,
    riskyUsers,
    riskyHosts,
    riskyIps,
    mitreTechniques,
    mitreTactics,
    unusualUsers,
    rareEvents,
    bruteForce,
    privilegeEscalation,
    recentStripPage,
    securityAlertTrend,
    detectionSummary,
  ] = await Promise.allSettled([
    jsonV3('/model-based-active-alert', win),
    jsonV3('/model-based-active-alert', { ...win, severity: 'high' }),
    jsonV3('/model-based-active-alert', { ...win, severity: 'critical' }),
    jsonV3('/model-based-active-alert', { ...win, severity: 'medium' }),
    jsonV3('/model-based-active-alert', { ...win, severity: 'low' }),
    jsonV3('/model-based-active-alert', { ...win, severity: 'informational' }),
    jsonV3('/risky', { ...win, entity_type: 'user' }),
    jsonV3('/risky', { ...win, entity_type: 'host' }),
    jsonV3('/risky', { ...win, entity_type: 'ip' }),
    jsonV3('/mitre-techniques', win),
    jsonV3('/mitre-tactics', win),
    jsonV3('/unusual-user-activities/count', win),
    jsonV3('/high-risk-rare-events/count', { ...win, severity: 'high' }),
    jsonV3('/brute-force-detections/count', win),
    jsonV3('/privilege-escalation/count', win),
    modelDrilldown(range, {
      page: 1,
      limit: recentAlertDisplayLimit,
      recentMinutes: recentAlertWindowMinutes,
    }),
    jsonV3('/security-alert-trend', win),
    jsonV3('/detection-summary', win),
  ]);

  return {
    totalAlerts: settled(totalAlerts),
    highAlerts: settled(highAlerts),
    criticalAlerts: settled(criticalAlerts),
    mediumAlerts: settled(mediumAlerts),
    lowAlerts: settled(lowAlerts),
    informationalAlerts: settled(informationalAlerts),
    riskyUsers: settled(riskyUsers),
    riskyHosts: settled(riskyHosts),
    riskyIps: settled(riskyIps),
    mitreTechniques: settled(mitreTechniques),
    mitreTactics: settled(mitreTactics),
    unusualUsers: settled(unusualUsers),
    rareEvents: settled(rareEvents),
    bruteForce: settled(bruteForce),
    privilegeEscalation: settled(privilegeEscalation),
    recentStripAlerts: settled(recentStripPage)?.items || [],
    securityAlertTrend: settled(securityAlertTrend) || null,
    detectionSummary: settled(detectionSummary) || null,
  };
}

/** v2-shaped API surface backed by aisoc3 routes. */
export const api = {
  modelBasedActiveAlertCount: (range, opts = {}) =>
    jsonV3('/model-based-active-alert', {
      ...drilldownWindow(range, opts),
      ...(opts.severity ? { severity: opts.severity } : {}),
    }),

  dashboard: async (range) => {
    const b = await fetchV3DashboardBundle(range);
    return buildSyntheticDashboard(range, b);
  },

  heroHighAlerts: async (range) => ({
    highAlerts: Number(await jsonV3('/model-based-active-alert', { ...exactWindow(range), severity: 'high' })) || 0,
    drillDown: { type: 'alerts', title: 'High Alerts', subtitle: 'High severity only', filter: { severity: 'high' } },
  }),

  alertsPage: (range, opts = {}) => pickDrilldown(range, opts),

  unusualUserActivitiesPage: (range, opts = {}) => unusualUserActivitiesDrilldown(range, opts),

  alerts: async (range, limit = 80, pageOrOpts, maybeOpts) => {
    let page = 1;
    let opts = {};
    if (typeof pageOrOpts === 'number') {
      page = pageOrOpts;
      opts = maybeOpts || {};
    } else {
      opts = pageOrOpts || {};
    }
    const { items } = await pickDrilldown(range, { ...opts, page, limit });
    return items;
  },

  alert: (id, range) => jsonV3(`/alerts/${encodeURIComponent(id)}`, exactWindow(range)),

  riskyUsersPage: (range, opts = {}) => riskyDrilldown(range, 'user', opts),

  riskyEntityProfile: (range, entityType, entityValue) =>
    jsonV3('/risky/entity-profile', {
      ...exactWindow(range),
      entity_type: entityType,
      entity_value: entityValue,
    }),
  riskyHostsPage: (range, opts = {}) => riskyDrilldown(range, 'host', opts),
  riskyIpsPage: (range, opts = {}) => riskyDrilldown(range, 'ip', opts),

  detectionSummary: (range) => jsonV3('/detection-summary', exactWindow(range)),

  securityKpi: async (range, cardId) => {
    const id = String(cardId).padStart(2, '0');
    const win = exactWindow(range);
    if (id === '06') {
      const data = await jsonV3('/mitre-techniques', win);
      return {
        id,
        value: data?.taggedAlerts ?? 0,
        drillDown: { type: 'mitre-techniques', techniques: data?.techniques || [] },
      };
    }
    if (id === '07') {
      const data = await jsonV3('/mitre-tactics', win);
      return {
        id,
        value: data?.taggedAlerts ?? 0,
        drillDown: { type: 'mitre-tactics', tactics: data?.tactics || [] },
      };
    }
    throw new Error(`No v3 security KPI card ${id}`);
  },

  peerGroups: async () => null,
  incidentsPage: async () => ({ items: [], pagination: { page: 1, limit: 100, total: 0, totalPages: 1 } }),
  alertDetectors: async () => [],
};

function threatTrendFromBundle(bundle, range) {
  const trend = bundle.securityAlertTrend;
  const eventsChart =
    Array.isArray(trend?.eventsChart) && trend.eventsChart.length >= 2
      ? trend.eventsChart
      : buildTrendChartFromAlerts(bundle.recentStripAlerts, range);
  const events =
    Array.isArray(trend?.events) && trend.events.length >= 2
      ? trend.events
      : eventsChart.map((p) => Number(p.count) || 0);
  const totalEvents =
    Number(trend?.totalEvents) ||
    events.reduce((sum, n) => sum + (Number(n) || 0), 0) ||
    Number(bundle.totalAlerts) ||
    0;
  return {
    totalEvents,
    events,
    eventsChart,
    alertsTrendPercent: Number(trend?.alertsTrendPercent) || 0,
  };
}

export function buildSyntheticDashboard(range, bundle) {
  const total = Number(bundle.totalAlerts) || 0;
  const crit = Number(bundle.criticalAlerts) || 0;
  const high = Number(bundle.highAlerts) || 0;
  const med = Number(bundle.mediumAlerts) || 0;
  const low = Number(bundle.lowAlerts) || 0;
  const informational = Number(bundle.informationalAlerts) || 0;
  const threatTrend = threatTrendFromBundle(bundle, range);
  const detSummary = bundle.detectionSummary || {};
  const mitre = (bundle.mitreTechniques?.techniques || []).slice(0, 8).map((m) => ({
    id: m.techniqueId,
    name: m.name && m.name !== m.techniqueId ? m.name : '',
    count: m.count,
    tactic: m.tactic,
  }));
  const mitreByTactic = (bundle.mitreTactics?.tactics || []).slice(0, 8);

  return {
    range: windowPreset(range),
    ...exactWindow(range),
    header: {
      totalAlerts: total,
      openAlerts: total,
      threatLevel: high + crit > 10 ? 3 : high + crit > 0 ? 2 : 0,
      threatLabels: ['Low', 'Guarded', 'Elevated', 'High', 'Severe'],
      alertsTrendPercent: threatTrend.alertsTrendPercent,
      criticalAlerts: crit,
      highConfidenceAlerts: Number(detSummary.highConfidenceAlerts) || 0,
      highConfidenceRate: Number(detSummary.highConfidenceRate) || 0,
      activeIncidents: 0,
      closedIncidents: 0,
      ingestLagSec: null,
    },
    panels: {
      severityBreakdown: { critical: crit, high, medium: med, low, informational },
      detectionSummary: detSummary,
      threatTrend,
      mitre,
      mitreByTactic,
      mitreTaggedTotal: bundle.mitreTechniques?.taggedAlerts ?? 0,
      mitreTacticTaggedTotal: bundle.mitreTactics?.taggedAlerts ?? 0,
      riskyUserCount: Number(bundle.riskyUsers) || 0,
      riskyHostCount: Number(bundle.riskyHosts) || 0,
      riskyIpCount: Number(bundle.riskyIps) || 0,
      unusualUserActivityTotal: Number(bundle.unusualUsers) || 0,
      highRiskRareEventTotal: Number(bundle.rareEvents) || 0,
      bruteForceCount: Number(bundle.bruteForce) || 0,
      privilegeEscalationCount: Number(bundle.privilegeEscalation) || 0,
      topRiskyUsers: [],
      topHosts: [],
      topRiskyIps: [],
    },
    kpis: [],
  };
}
