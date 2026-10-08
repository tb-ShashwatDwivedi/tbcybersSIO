import { getData, postData, buildBackendSseUrl } from '../../../components/api/fetchApi';

const V2_PREFIX = '/ai-soc/v2';

function v2Url(path) {
  return `${V2_PREFIX}${path.startsWith('/') ? path : `/${path}`}`;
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

/**
 * GET via shared-lib axios interceptor (`api` + session token).
 * Returns unwrapped `data` (or full envelope when pagination meta is present — see getData).
 */
async function getV2(path, params = {}) {
  const raw = await getData(v2Url(path), cleanParams(params));
  if (raw == null) return null;
  if (raw.success === false) {
    throw new Error(raw.message || 'Request failed');
  }
  return raw;
}

/** Always unwrap to payload `data` (or raw if already unwrapped). */
async function json(path, params = {}) {
  const raw = await getV2(path, params);
  if (raw == null) return null;
  if (typeof raw === 'object' && !Array.isArray(raw) && 'data' in raw && ('success' in raw || 'pagination' in raw || 'message' in raw)) {
    return raw.data;
  }
  return raw;
}

/** EventSource URL for live EPS — uses platform BACKEND_URL + access token. */
export async function openSearchIndexingStreamUrl() {
  return buildBackendSseUrl(`${V2_PREFIX}/api/metrics/opensearch-indexing/stream`);
}

function alertQueryParams(range, page, limit, opts = {}) {
  const params = {
    range,
    limit: String(limit),
    page: String(page),
  };
  if (opts.fresh !== false && (opts.fresh || page === 1)) {
    params.fresh = '1';
  }
  if (opts.recentMinutes) params.recentMinutes = String(opts.recentMinutes);
  if (opts.since) params.since = opts.since;
  if (opts.mitre) params.mitre = opts.mitre;
  if (opts.mitreTechniques?.length) params.mitreTechniques = opts.mitreTechniques.join(',');
  if (opts.module) params.module = opts.module;
  if (opts.entity) params.entity = opts.entity;
  if (opts.kpiKey) params.kpiKey = opts.kpiKey;
  if (opts.severity) params.severity = opts.severity;
  if (opts.severities?.length) params.severities = opts.severities.join(',');
  if (opts.detector) params.detector = opts.detector;
  if (opts.detectorExact) params.detectorExact = '1';
  if (opts.unreviewed) params.unreviewed = 'true';
  return params;
}

export function rangeToIsoFrom(range) {
  const hours = range === '30d' ? 30 * 24 : range === '7d' ? 7 * 24 : 24;
  return new Date(Date.now() - hours * 3600000).toISOString();
}

/** One alerts page — includes `pagination` (use for drawer prev/next). */
async function alertsPage(range, opts = {}) {
  const limit = opts.limit ?? 100;
  const page = opts.page ?? 1;
  const params = alertQueryParams(range, page, limit, opts);
  const body = await getV2('/api/alerts', params);
  const items = Array.isArray(body?.data)
    ? body.data
    : Array.isArray(body)
      ? body
      : [];
  const pagination = body?.pagination || {
    page,
    limit,
    total: items.length,
    totalPages: items.length < limit ? page : page + 1,
  };
  return { items, pagination };
}

/** Walk server pages until `pagination.totalPages`. */
async function fetchAllAlertPages(range, opts = {}) {
  const limit = opts.limit ?? 100;
  const maxPages = opts.maxPages ?? 50;
  const byId = new Map();
  let total = 0;
  let totalPages = 1;

  for (let page = 1; page <= maxPages && page <= totalPages; page++) {
    const { items, pagination } = await alertsPage(range, { ...opts, page, limit });
    total = pagination.total ?? total;
    totalPages = Math.max(1, pagination.totalPages ?? Math.ceil((total || 1) / limit));
    for (const row of items) byId.set(row.id, row);
    if (!items.length && page > 1) break;
    if (page >= totalPages) break;
  }

  return { items: [...byId.values()], total: total || byId.size };
}

export const SECURITY_KPI_CARD_IDS = [
  '01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12', '13', '14', '15',
];

export const KPI_MODULE_IDS = [
  'behavior_analysis',
  'string_comparators',
  'peer_group_analysis',
  'robotic_behavior',
  'sequence_analysis',
  'event_rarity',
  'algo_generated_domain',
];

export const api = {
  health: () => json('/api/health'),
  ingestStatus: () => json('/api/ingest/status'),
  dashboard: (range, opts) =>
    json('/api/dashboard', { range, ...(opts?.fresh ? { fresh: '1' } : {}) }),
  /** Hero third card — high severity (route id legacy: critical-alerts). */
  heroHighAlerts: (range, opts = {}) =>
    json('/api/dashboard/hero/critical-alerts', {
      range,
      ...(opts.fresh ? { fresh: '1' } : {}),
    }),
  dashboardSummary: (range, opts) =>
    json('/api/dashboard/summary', { range, ...(opts?.fresh ? { fresh: '1' } : {}) }),
  dashboardKpis: (range, opts) =>
    json('/api/dashboard/kpis', { range, ...(opts?.fresh ? { fresh: '1' } : {}) }),
  dashboardKpiModule: (range, moduleId, opts) =>
    json(`/api/dashboard/kpis/${encodeURIComponent(moduleId)}`, {
      range,
      ...(opts?.fresh ? { fresh: '1' } : {}),
    }),
  dashboardPanels: (range, opts) =>
    json('/api/dashboard/panels', { range, ...(opts?.fresh ? { fresh: '1' } : {}) }),
  /** Single Security KPI card (01–15). */
  securityKpi: async (range, cardId, opts = {}) => {
    const id = String(cardId).padStart(2, '0');
    const data = await json(`/api/dashboard/security-kpis/${id}`, {
      range,
      ...(opts.fresh ? { fresh: '1' } : {}),
    });
    return data?.card ?? data;
  },
  /** All Security KPI cards (one response). */
  securityKpis: (range, opts = {}) =>
    json('/api/dashboard/security-kpis', {
      range,
      ...(opts.fresh ? { fresh: '1' } : {}),
    }),
  /** Paginated risky-users roster (KPI card 03 drill-down). */
  riskyUsersPage: async (range, opts = {}) => {
    const page = opts.page ?? 1;
    const limit = opts.limit ?? 50;
    const body = await getV2('/api/dashboard/risky-users', {
      range,
      page: String(page),
      limit: String(limit),
      fresh: '1',
    });
    const items = Array.isArray(body?.data) ? body.data : [];
    const pagination = body?.pagination || {
      page,
      limit,
      total: items.length,
      totalPages: 1,
    };
    return { items, pagination };
  },
  incidentsPage: async (range, opts = {}) => {
    const page = opts.page ?? 1;
    const limit = opts.limit ?? 100;
    const params = {
      range,
      from: opts.from || rangeToIsoFrom(range),
      page: String(page),
      limit: String(limit),
      fresh: '1',
    };
    if (opts.status) params.status = opts.status;
    if (opts.severity) params.severity = opts.severity;
    const body = await getV2('/api/incidents', params);
    const items = Array.isArray(body?.data)
      ? body.data
      : Array.isArray(body)
        ? body
        : [];
    const pagination = body?.pagination || {
      page,
      limit,
      total: items.length,
      totalPages: 1,
    };
    return { items, pagination };
  },
  alerts: async (range, limit = 80, pageOrOpts, maybeOpts) => {
    let page = 1;
    let opts = {};
    if (typeof pageOrOpts === 'number') {
      page = pageOrOpts;
      opts = maybeOpts || {};
    } else {
      opts = pageOrOpts || {};
    }
    const { items } = await alertsPage(range, { ...opts, page, limit });
    return items;
  },
  alertsPage,
  /** Distinct detector names in drill scope (ignores detector/severity picks). */
  alertDetectors: async (range, opts = {}) => {
    const { detectorExact, severity, severities, ...scope } = opts;
    const params = alertQueryParams(range, 1, 1, { ...scope, fresh: false });
    delete params.page;
    delete params.limit;
    const data = await json('/api/alerts/detectors', params);
    return Array.isArray(data) ? data : [];
  },
  alertsAllInWindow: (range, opts = {}) => fetchAllAlertPages(range, opts),
  alertsFiltered: async (range, opts = {}) => {
    const { items } = await fetchAllAlertPages(range, opts);
    return items;
  },
  alertsFilteredPage: (range, opts = {}) => alertsPage(range, opts),
  alert: (id, range) => json(`/api/alerts/${encodeURIComponent(id)}`, { range }),
  /** CyberSIO gateway → ai-soc v2 → analytics (or local OS). Body: ng-siem review shape. */
  submitReview: (id, body) =>
    postData(v2Url(`/api/alerts/${encodeURIComponent(id)}/review`), body || {}),
  userContext: (username, range) =>
    json(`/api/users/${encodeURIComponent(username)}`, { range }),
  hostContext: (hostname, range) =>
    json(`/api/hosts/${encodeURIComponent(hostname)}`, { range }),
  ipContext: (ip, range) => json(`/api/ips/${encodeURIComponent(ip)}`, { range }),
  peerGroups: (range, opts = {}) =>
    json('/api/peer-groups', {
      range,
      limit: String(opts.limit ?? 50),
      page: String(opts.page ?? 1),
      ...(opts.fresh ? { fresh: '1' } : {}),
    }),
  peerGroup: (id, range) =>
    json(`/api/peer-groups/${encodeURIComponent(id)}`, { range }),
  openSearchIndexing: () => json('/api/metrics/opensearch-indexing'),
};
