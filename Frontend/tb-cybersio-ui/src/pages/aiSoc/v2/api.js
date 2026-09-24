function apiBase() {
  const backend = (typeof localStorage !== "undefined" ? localStorage.getItem("BACKEND_URL") : null) || "";
  if (backend) return `${backend.replace(/\/$/, "")}/ai-soc/v2`;
  return "/ai-soc/v2";
}
function apiToken() {
  if (typeof localStorage === "undefined") return "";
  return localStorage.getItem("AI_SOC2_API_TOKEN") || "";
}
async function fetchApi(path, init) {
  const sep = path.includes("?") ? "&" : "?";
  const token = apiToken();
  const res = await fetch(`${apiBase()}${path}${sep}_=${Date.now()}`, {
    cache: "no-store",
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? {
        Authorization: `Bearer ${token}`
      } : {}),
      ...(init?.headers || {})
    }
  });
  const body = await res.json();
  if (!res.ok || body.success === false) {
    throw new Error(body.message || `Request failed ${res.status}`);
  }
  return body;
}
async function json(path, init) {
  const body = await fetchApi(path, init);
  return body.data;
}

function alertQueryParams(range, page, limit, opts = {}) {
  const q = new URLSearchParams({
    range,
    fresh: "1",
    limit: String(limit),
    page: String(page),
  });
  if (opts.recentMinutes) q.set("recentMinutes", String(opts.recentMinutes));
  if (opts.since) q.set("since", opts.since);
  if (opts.mitre) q.set("mitre", opts.mitre);
  if (opts.mitreTechniques?.length) q.set("mitreTechniques", opts.mitreTechniques.join(","));
  if (opts.module) q.set("module", opts.module);
  if (opts.entity) q.set("entity", opts.entity);
  if (opts.kpiKey) q.set("kpiKey", opts.kpiKey);
  if (opts.severity) q.set("severity", opts.severity);
  if (opts.severities?.length) q.set("severities", opts.severities.join(","));
  if (opts.detector) q.set("detector", opts.detector);
  if (opts.unreviewed) q.set("unreviewed", "true");
  return q;
}

export function rangeToIsoFrom(range) {
  const hours = range === "30d" ? 30 * 24 : range === "7d" ? 7 * 24 : 24;
  return new Date(Date.now() - hours * 3600000).toISOString();
}

/** One alerts page — includes `pagination` (use for drawer prev/next). */
async function alertsPage(range, opts = {}) {
  const limit = opts.limit ?? 100;
  const page = opts.page ?? 1;
  const q = alertQueryParams(range, page, limit, opts);
  const body = await fetchApi(`/api/alerts?${q}`);
  const items = Array.isArray(body.data) ? body.data : [];
  const pagination = body.pagination || {
    page,
    limit,
    total: items.length,
    totalPages: items.length < limit ? page : page + 1,
  };
  return { items, pagination };
}

/** Walk server pages until `pagination.totalPages` (not raw chunk length — post-filter pages can be short). */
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

export const KPI_MODULE_IDS = [
  "behavior_analysis",
  "string_comparators",
  "peer_group_analysis",
  "robotic_behavior",
  "sequence_analysis",
  "event_rarity",
  "algo_generated_domain",
];

export const api = {
  health: () => json("/api/health"),
  ingestStatus: () => json("/api/ingest/status"),
  dashboard: (range, opts) => json(`/api/dashboard?range=${range}${opts?.fresh ? "&fresh=1" : ""}`),
  dashboardSummary: (range, opts) =>
    json(`/api/dashboard/summary?range=${range}${opts?.fresh ? "&fresh=1" : ""}`),
  dashboardKpis: (range, opts) =>
    json(`/api/dashboard/kpis?range=${range}${opts?.fresh ? "&fresh=1" : ""}`),
  dashboardKpiModule: (range, moduleId, opts) =>
    json(`/api/dashboard/kpis/${encodeURIComponent(moduleId)}?range=${range}${opts?.fresh ? "&fresh=1" : ""}`),
  dashboardPanels: (range, opts) =>
    json(`/api/dashboard/panels?range=${range}${opts?.fresh ? "&fresh=1" : ""}`),
  /** Single Security KPI card (01–15). */
  securityKpi: async (range, cardId, opts = {}) => {
    const id = String(cardId).padStart(2, "0");
    const data = await json(
      `/api/dashboard/security-kpis/${id}?range=${range}${opts.fresh ? "&fresh=1" : ""}`
    );
    return data.card;
  },
  /** All 15 Security KPI cards (one response). */
  securityKpis: (range, opts = {}) =>
    json(`/api/dashboard/security-kpis?range=${range}${opts.fresh ? "&fresh=1" : ""}`),
  incidentsPage: async (range, opts = {}) => {
    const page = opts.page ?? 1;
    const limit = opts.limit ?? 100;
    const q = new URLSearchParams({
      range,
      from: opts.from || rangeToIsoFrom(range),
      page: String(page),
      limit: String(limit),
      fresh: "1",
    });
    if (opts.status) q.set("status", opts.status);
    if (opts.severity) q.set("severity", opts.severity);
    const body = await fetchApi(`/api/incidents?${q}`);
    const items = Array.isArray(body.data) ? body.data : [];
    const pagination = body.pagination || {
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
    if (typeof pageOrOpts === "number") {
      page = pageOrOpts;
      opts = maybeOpts || {};
    } else {
      opts = pageOrOpts || {};
    }
    const { items } = await alertsPage(range, { ...opts, page, limit });
    return items;
  },
  alertsPage,
  /** Full-window list for drawers — respects server `pagination.totalPages`. */
  alertsAllInWindow: (range, opts = {}) => fetchAllAlertPages(range, opts),
  /** Filtered list with server-side paging (all pages up to maxPages). */
  alertsFiltered: async (range, opts = {}) => {
    const { items } = await fetchAllAlertPages(range, opts);
    return items;
  },
  alertsFilteredPage: (range, opts = {}) => alertsPage(range, opts),
  alert: (id, range) => json(`/api/alerts/${encodeURIComponent(id)}?range=${range}`),
  userContext: (username, range) =>
    json(`/api/users/${encodeURIComponent(username)}?range=${range}`),
  hostContext: (hostname, range) =>
    json(`/api/hosts/${encodeURIComponent(hostname)}?range=${range}`),
  ipContext: (ip, range) => json(`/api/ips/${encodeURIComponent(ip)}?range=${range}`),
  peerGroups: (range, opts = {}) => {
    const q = new URLSearchParams({
      range,
      limit: String(opts.limit ?? 50),
      page: String(opts.page ?? 1),
    });
    if (opts.fresh) q.set("fresh", "1");
    return json(`/api/peer-groups?${q}`);
  },
  peerGroup: (id, range) => json(`/api/peer-groups/${encodeURIComponent(id)}?range=${range}`),
  /** Cluster-wide OpenSearch `index_total` counter (poll ~1s; delta = EPS). */
  openSearchIndexing: () => json("/api/metrics/opensearch-indexing"),
};