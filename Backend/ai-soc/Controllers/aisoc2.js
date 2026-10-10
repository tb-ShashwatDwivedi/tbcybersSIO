const { healthSnapshot, alertsPerSecond } = require('../Service/aisoc2/os');
const { noteEpsSample } = require('../Service/aisoc2/epsPeak');
const { redisStatus } = require('../Service/aisoc2/redis');
const { cached, invalidate } = require('../Service/aisoc2/cache');
const {
  getDashboard,
  getDashboardKpisList,
  getRiskyUsersRoster,
  getRiskyHostsRoster,
  getRiskyIpsRoster,
  loadKpiContext,
  buildDashboardKpis,
} = require('../Service/aisoc2/dashboard');
const { MODULES, resolveTimeWindow, rangeFields } = require('../Service/aisoc2/modules');
const {
  listAlerts,
  listAlertDetectors,
  listAlertsInWindow,
  listIncidentsInWindow,
  getAlert,
  getIncident,
  getHostContext,
  getUserContext,
  getIpContext,
  submitReview,
} = require('../Service/aisoc2/alerts');
const { listBaselines, getBaseline } = require('../Service/aisoc2/baselines');
const { listPeerGroups, getPeerGroup } = require('../Service/aisoc2/peers');
const { CARD_IDS, getSecurityKpiCards, getSecurityKpiCard } = require('../Service/aisoc2/securityKpis');
const { getHighAlertsHero } = require('../Service/aisoc2/heroMetrics');
const { getIngestStatus, listLogs } = require('../Service/aisoc2/ingest');
const { parsePagination, buildPaginationMeta } = require('../Utils/pagination');

const TTL = {
  dashboard: 3000,
  alerts: 1000,
  baselines: 2000,
  alertDetail: 2000,
  incident: 5000,
  baselineDetail: 8000,
  peerGroups: 8000,
  peerGroupDetail: 8000,
};

const aisoc2Controller = {};

function sendOk(res, message, data, pagination = null) {
  const body = { success: true, message, data, errors: null };
  if (pagination) body.pagination = pagination;
  res.json(body);
}

function sendPagedList(res, message, items, total, page, limit) {
  sendOk(res, message, items, buildPaginationMeta(page, limit, total));
}

function sendPagedPayload(res, message, data, total, page, limit) {
  sendOk(res, message, data, buildPaginationMeta(page, limit, total));
}

aisoc2Controller.noCacheHeaders = (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  next();
};

aisoc2Controller.apiHealth = async (_req, res) => {
  try {
    const os = await healthSnapshot();
    const cache = await redisStatus();
    const ok = os.cluster !== 'red';
    res.status(ok ? 200 : 503).json({
      success: ok,
      message: ok ? 'ok' : 'OpenSearch degraded',
      data: { os, cache, readOnly: true },
      errors: ok ? null : ['cluster check failed'],
    });
  } catch (err) {
    res.status(503).json({ success: false, message: err.message, data: null, errors: [err.message] });
  }
};

aisoc2Controller.health = (_req, res) => {
  res.json({ status: 'healthy', message: 'AI-SOC2 dashboard API is running' });
};

aisoc2Controller.openSearchIndexing = async (_req, res) => {
  try {
    const eps = await alertsPerSecond();
    const { peakEps, peakAt } = await noteEpsSample(eps);
    sendOk(res, 'Alerts EPS (detections index, last 1s)', {
      eps,
      peakEps,
      peakAt,
      index: 'detections',
      at: new Date().toISOString(),
    });
  } catch (err) {
    console.error('metrics/opensearch-indexing', err);
    res.status(503).json({
      success: false,
      message: err.message,
      data: null,
      errors: [err.message],
    });
  }
};

/** SSE: `event: eps` every 1s — `{ eps, at }` from detections index only (last 1s doc count). */
aisoc2Controller.heroCriticalAlerts = async (req, res) => {
  try {
    const range = dashboardRange(req);
    const cacheKey = `hero:high-alerts:${range}`;
    if (String(req.query.fresh || '') === '1') invalidate(cacheKey);
    const ttl = dashboardTtl(range);
    const data = await cached(cacheKey, ttl, () => getHighAlertsHero(range), { staleMs: 0 });
    sendOk(res, 'High alerts hero', data);
  } catch (err) {
    console.error('dashboard/hero/critical-alerts', err);
    res.status(500).json({ success: false, message: err.message, data: null, errors: [err.message] });
  }
};

aisoc2Controller.openSearchIndexingStream = (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') res.flushHeaders();

  let timer = null;
  let closed = false;

  const close = () => {
    if (closed) return;
    closed = true;
    if (timer) clearTimeout(timer);
    try {
      res.end();
    } catch {
      /* client gone */
    }
  };

  req.on('close', close);

  const tick = async () => {
    if (closed) return;
    try {
      const eps = await alertsPerSecond();
      const { peakEps, peakAt } = await noteEpsSample(eps);
      res.write(
        `event: eps\ndata: ${JSON.stringify({
          eps,
          peakEps,
          peakAt,
          at: new Date().toISOString(),
        })}\n\n`
      );
    } catch (err) {
      console.error('metrics/opensearch-indexing/stream', err);
      res.write(`event: error\ndata: ${JSON.stringify({ message: err.message })}\n\n`);
    }
    if (!closed) timer = setTimeout(tick, 1000);
  };

  tick();
};

aisoc2Controller.ingestStatus = async (_req, res) => {
  try {
    const data = await getIngestStatus();
    res.json({ success: true, message: 'Ingest status', data, errors: null });
  } catch (err) {
    console.error('ingest/status', err);
    res.status(500).json({ success: false, message: err.message, data: null, errors: [err.message] });
  }
};

aisoc2Controller.ingestLogs = async (req, res) => {
  try {
    const { page, limit } = parsePagination(req.query);
    const data = await listLogs({
      host: req.query.host,
      since: req.query.since,
      page,
      limit,
    });
    sendPagedPayload(res, 'Logs loaded', data, data.total, page, limit);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message, data: null, errors: [err.message] });
  }
};

function dashboardRange(req) {
  return resolveTimeWindow({
    timeRange: req.query.timeRange || req.query.range,
    date_from: req.query.date_from || req.query.from,
    date_to: req.query.date_to || req.query.to,
  });
}

function dashboardTtl(range) {
  const span = Number(range?.spanMs) || 0;
  if (span > 20 * 24 * 3600000 || range === '30d') return 120000;
  if (span > 36 * 3600000 || range === '7d') return 60000;
  return 5000;
}

function invalidateDashboardCache(range) {
  invalidate(`dashboard:${range}`);
  invalidate(`dashboard:summary:${range}`);
  invalidate(`dashboard:kpis:${range}`);
  invalidate(`dashboard:kpi-ctx:${range}`);
  invalidate(`dashboard:panels:${range}`);
  invalidate(`active-entities:${range}`);
  for (const m of MODULES) {
    invalidate(`dashboard:kpi:${m.id}:${range}`);
  }
  invalidate(`security-kpis:${range}`);
  invalidate(`hero:high-alerts:${range}`);
  invalidate(`risky-users:${range}`);
  invalidate(`risky-hosts:${range}`);
  invalidate(`risky-ips:${range}`);
  for (const id of CARD_IDS) {
    invalidate(`security-kpi:${id}:${range}`);
  }
}

async function loadDashboardPart(req, res, part, message) {
  try {
    const range = dashboardRange(req);
    if (String(req.query.fresh || '') === '1') invalidateDashboardCache(range);
    const ttl = dashboardTtl(range);
    const cacheKey = part === 'full' ? `dashboard:${range}` : `dashboard:${part}:${range}`;
    const data = await cached(cacheKey, ttl, () => getDashboard(range, part), { staleMs: 0 });
    res.json({ success: true, message, data, errors: null });
  } catch (err) {
    console.error(`dashboard/${part}`, err);
    res.status(500).json({ success: false, message: err.message, data: null, errors: [err.message] });
  }
}

aisoc2Controller.dashboard = (req, res) => loadDashboardPart(req, res, 'full', 'Dashboard loaded');
aisoc2Controller.dashboardSummary = (req, res) =>
  loadDashboardPart(req, res, 'summary', 'Dashboard summary loaded');
aisoc2Controller.dashboardKpis = async (req, res) => {
  try {
    const range = dashboardRange(req);
    if (String(req.query.fresh || '') === '1') invalidateDashboardCache(range);
    const ttl = dashboardTtl(range);
    const data = await cached(`dashboard:kpis:${range}`, ttl, () => getDashboardKpisList(range), {
      staleMs: 0,
    });
    res.json({ success: true, message: 'Dashboard KPIs loaded', data, errors: null });
  } catch (err) {
    console.error('dashboard/kpis', err);
    res.status(500).json({ success: false, message: err.message, data: null, errors: [err.message] });
  }
};

aisoc2Controller.dashboardKpiModule = async (req, res) => {
  try {
    const moduleId = String(req.params.moduleId || '');
    const known = MODULES.some((m) => m.id === moduleId);
    if (!known) {
      return res.status(400).json({
        success: false,
        message: `Unknown KPI module: ${moduleId}`,
        data: null,
        errors: [`Unknown KPI module: ${moduleId}`],
      });
    }
    const range = dashboardRange(req);
    if (String(req.query.fresh || '') === '1') {
      invalidate(`dashboard:kpi:${moduleId}:${range}`);
      invalidate(`dashboard:kpi-ctx:${range}`);
    }
    const ttl = dashboardTtl(range);
    const data = await cached(
      `dashboard:kpi:${moduleId}:${range}`,
      ttl,
      async () => {
        const ctx = await cached(`dashboard:kpi-ctx:${range}`, ttl, () => loadKpiContext(range), {
          staleMs: 0,
        });
        const { kpis } = buildDashboardKpis(ctx, moduleId);
        return { ...rangeFields(range), generatedAt: ctx.generatedAt, module: moduleId, kpis };
      },
      { staleMs: 0 }
    );
    res.json({ success: true, message: 'Dashboard KPI module loaded', data, errors: null });
  } catch (err) {
    console.error('dashboard/kpi module', err);
    res.status(500).json({ success: false, message: err.message, data: null, errors: [err.message] });
  }
};
aisoc2Controller.dashboardPanels = (req, res) =>
  loadDashboardPart(req, res, 'panels', 'Dashboard panels loaded');

aisoc2Controller.securityKpis = async (req, res) => {
  try {
    const range = dashboardRange(req);
    if (String(req.query.fresh || '') === '1') invalidateDashboardCache(range);
    const ttl = dashboardTtl(range);
    const data = await cached(`security-kpis:${range}`, ttl, () => getSecurityKpiCards(range), {
      staleMs: 0,
    });
    res.json({ success: true, message: 'Security KPI cards loaded', data, errors: null });
  } catch (err) {
    console.error('dashboard/security-kpis', err);
    res.status(500).json({ success: false, message: err.message, data: null, errors: [err.message] });
  }
};

aisoc2Controller.securityKpiCard = async (req, res) => {
  try {
    const cardId = String(req.params.cardId || '').padStart(2, '0');
    if (!CARD_IDS.includes(cardId)) {
      return res.status(400).json({
        success: false,
        message: `Unknown security KPI card: ${req.params.cardId}`,
        data: null,
        errors: [`Valid card ids: ${CARD_IDS.join(', ')}`],
      });
    }
    const range = dashboardRange(req);
    if (String(req.query.fresh || '') === '1') {
      invalidate(`security-kpi:${cardId}:${range}`);
      invalidate(`security-kpis:${range}`);
    }
    const ttl = dashboardTtl(range);
    const data = await cached(
      `security-kpi:${cardId}:${range}`,
      ttl,
      () => getSecurityKpiCard(range, cardId),
      { staleMs: 0 }
    );
    res.json({ success: true, message: 'Security KPI card loaded', data, errors: null });
  } catch (err) {
    const code = err.statusCode || 500;
    if (code >= 500) console.error('dashboard/security-kpi card', err);
    res.status(code).json({ success: false, message: err.message, data: null, errors: [err.message] });
  }
};

aisoc2Controller.riskyUsers = async (req, res) => {
  try {
    const range = dashboardRange(req);
    const { page, limit } = parsePagination(req.query);
    if (String(req.query.fresh || '') === '1') invalidate(`risky-users:${range}`);
    const ttl = dashboardTtl(range);
    const key = `risky-users:${range}:${page}:${limit}`;
    const data = await cached(key, ttl, () => getRiskyUsersRoster(range, { page, limit }), { staleMs: 0 });
    sendPagedList(res, 'Risky users loaded', data.users, data.total, data.page, data.limit);
  } catch (err) {
    const code = err.statusCode || 500;
    if (code >= 500) console.error('dashboard/risky-users', err);
    res.status(code).json({ success: false, message: err.message, data: null, errors: [err.message] });
  }
};

aisoc2Controller.riskyHosts = async (req, res) => {
  try {
    const range = dashboardRange(req);
    const { page, limit } = parsePagination(req.query);
    if (String(req.query.fresh || '') === '1') invalidate(`risky-hosts:${range}`);
    const ttl = dashboardTtl(range);
    const key = `risky-hosts:${range}:${page}:${limit}`;
    const data = await cached(key, ttl, () => getRiskyHostsRoster(range, { page, limit }), { staleMs: 0 });
    sendPagedList(res, 'Risky hosts loaded', data.hosts, data.total, data.page, data.limit);
  } catch (err) {
    const code = err.statusCode || 500;
    if (code >= 500) console.error('dashboard/risky-hosts', err);
    res.status(code).json({ success: false, message: err.message, data: null, errors: [err.message] });
  }
};

aisoc2Controller.riskyIps = async (req, res) => {
  try {
    const range = dashboardRange(req);
    const { page, limit } = parsePagination(req.query);
    if (String(req.query.fresh || '') === '1') invalidate(`risky-ips:${range}`);
    const ttl = dashboardTtl(range);
    const key = `risky-ips:${range}:${page}:${limit}`;
    const data = await cached(key, ttl, () => getRiskyIpsRoster(range, { page, limit }), { staleMs: 0 });
    sendPagedList(res, 'Risky IPs loaded', data.ips, data.total, data.page, data.limit);
  } catch (err) {
    const code = err.statusCode || 500;
    if (code >= 500) console.error('dashboard/risky-ips', err);
    res.status(code).json({ success: false, message: err.message, data: null, errors: [err.message] });
  }
};

aisoc2Controller.alerts = async (req, res) => {
  try {
    const { page, limit } = parsePagination(req.query);
    const window = dashboardRange(req);
    if (req.query.heatmapDay != null) {
      const { items, total } = await listAlertsInWindow({
        heatmapDay: req.query.heatmapDay,
        heatmapHour: req.query.heatmapHour,
        range: window,
        page,
        limit,
      });
      return sendPagedList(res, 'Alerts loaded', items, total, page, limit);
    }
    const q = {
      range: window,
      module: req.query.module,
      unreviewed: req.query.unreviewed,
      entity: req.query.entity,
      mitre: req.query.mitre,
      mitreTechniques: req.query.mitreTechniques
        ? String(req.query.mitreTechniques)
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined,
      severity: req.query.severity,
      severities: req.query.severities
        ? String(req.query.severities)
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined,
      page,
      limit,
      kpiKey: req.query.kpiKey,
      recentMinutes: req.query.recentMinutes,
      since: req.query.since,
      detector: req.query.detector,
      detectorExact: String(req.query.detectorExact || '') === '1' || req.query.detectorExact === 'true',
    };
    const key = `alerts:${q.range || ''}:${q.module || ''}:${q.unreviewed || ''}:${q.entity || ''}:${q.mitre || ''}:${(q.mitreTechniques || []).join(',')}:${q.severity || ''}:${(q.severities || []).join(',')}:${q.kpiKey || ''}:${q.recentMinutes || ''}:${q.since || ''}:${q.detector || ''}:${q.detectorExact ? '1' : ''}:${page}:${limit}`;
    if (String(req.query.fresh || '') === '1') invalidate(key);
    const { items, total } = await cached(key, TTL.alerts, () => listAlerts(q), { staleMs: 0 });
    sendPagedList(res, 'Alerts loaded', items, total, page, limit);
  } catch (err) {
    const code = err.statusCode || 500;
    res.status(code).json({ success: false, message: err.message, data: null, errors: [err.message] });
  }
};

aisoc2Controller.alertDetectors = async (req, res) => {
  try {
    const window = dashboardRange(req);
    const q = {
      range: window,
      module: req.query.module,
      unreviewed: req.query.unreviewed,
      entity: req.query.entity,
      mitre: req.query.mitre,
      mitreTechniques: req.query.mitreTechniques
        ? String(req.query.mitreTechniques).split(',').map((s) => s.trim()).filter(Boolean)
        : undefined,
      kpiKey: req.query.kpiKey,
      detector: req.query.detector,
    };
    const key = `alertDetectors:${window.key}:${q.module || ''}:${q.unreviewed || ''}:${q.entity || ''}:${q.mitre || ''}:${(q.mitreTechniques || []).join(',')}:${q.kpiKey || ''}:${q.detector || ''}`;
    const data = await cached(key, TTL.alerts, () => listAlertDetectors(q), { staleMs: 0 });
    sendOk(res, 'Alert detectors loaded', data);
  } catch (err) {
    const code = err.statusCode || 500;
    res.status(code).json({ success: false, message: err.message, data: null, errors: [err.message] });
  }
};

aisoc2Controller.incidents = async (req, res) => {
  try {
    const window = dashboardRange(req);
    const { page, limit } = parsePagination(req.query);
    const { items, total } = await listIncidentsInWindow({
      from: window.from,
      to: window.to,
      status: req.query.status ? String(req.query.status) : undefined,
      severity: req.query.severity ? String(req.query.severity) : undefined,
      page,
      limit,
    });
    sendPagedList(res, 'Incidents loaded', items, total, page, limit);
  } catch (err) {
    const code = err.statusCode || 500;
    res.status(code).json({ success: false, message: err.message, data: null, errors: [err.message] });
  }
};

aisoc2Controller.incidentById = async (req, res) => {
  try {
    const window = dashboardRange(req);
    const data = await cached(`incident:${req.params.id}:${window.key}`, TTL.incident, () =>
      getIncident(req.params.id, { range: window })
    );
    res.json({ success: true, message: 'Incident loaded', data, errors: null });
  } catch (err) {
    const code = err.statusCode || 500;
    res.status(code).json({ success: false, message: err.message, data: null, errors: [err.message] });
  }
};

aisoc2Controller.alertById = async (req, res) => {
  try {
    const window = dashboardRange(req);
    const data = await cached(`alert:${req.params.id}:${window.key}`, TTL.alertDetail, () =>
      getAlert(req.params.id, { range: window })
    );
    res.json({ success: true, message: 'Alert loaded', data, errors: null });
  } catch (err) {
    const code = err.statusCode || 500;
    res.status(code).json({ success: false, message: err.message, data: null, errors: [err.message] });
  }
};

aisoc2Controller.submitReview = async (req, res) => {
  try {
    const id = req.params.id;
    const body = req.body || {};
    const payload = {
      verdict: body.verdict,
      note: body.note,
      suppress: body.suppress,
      incident_id: body.incident_id,
    };
    const data = await submitReview(id, payload);
    invalidate(`alert:${id}`);
    invalidate('alerts:');
    sendOk(res, 'Review saved', data);
  } catch (err) {
    const code = err.statusCode || 500;
    res.status(code).json({ success: false, message: err.message, data: null, errors: [err.message] });
  }
};

aisoc2Controller.hostContext = async (req, res) => {
  try {
    const window = dashboardRange(req);
    const data = await cached(`host:${req.params.hostname}:${window.key}`, TTL.alertDetail, () =>
      getHostContext(req.params.hostname, { range: window })
    );
    res.json({ success: true, message: 'Host context', data, errors: null });
  } catch (err) {
    const code = err.statusCode || 500;
    res.status(code).json({ success: false, message: err.message, data: null, errors: [err.message] });
  }
};

aisoc2Controller.userContext = async (req, res) => {
  try {
    const window = dashboardRange(req);
    const data = await cached(`user:${req.params.username}:${window.key}`, TTL.alertDetail, () =>
      getUserContext(req.params.username, { range: window })
    );
    res.json({ success: true, message: 'User context', data, errors: null });
  } catch (err) {
    const code = err.statusCode || 500;
    res.status(code).json({ success: false, message: err.message, data: null, errors: [err.message] });
  }
};

aisoc2Controller.ipContext = async (req, res) => {
  try {
    const window = dashboardRange(req);
    const data = await cached(`ip:${req.params.ip}:${window.key}`, TTL.alertDetail, () =>
      getIpContext(req.params.ip, { range: window })
    );
    res.json({ success: true, message: 'IP context', data, errors: null });
  } catch (err) {
    const code = err.statusCode || 500;
    res.status(code).json({ success: false, message: err.message, data: null, errors: [err.message] });
  }
};

aisoc2Controller.baselines = async (req, res) => {
  try {
    const window = dashboardRange(req);
    const { page, limit } = parsePagination(req.query);
    const cacheKey = `baselines:${window.key}:${page}:${limit}:${req.query.type || ''}:${req.query.q || ''}`;
    const data = await cached(cacheKey, TTL.baselines, () =>
      listBaselines({ range: window, page, limit, type: req.query.type, q: req.query.q })
    );
    sendPagedPayload(res, 'Baselines loaded', data, data.total, page, limit);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message, data: null, errors: [err.message] });
  }
};

aisoc2Controller.baselineByTypeValue = async (req, res) => {
  try {
    const data = await cached(`baseline:${req.params.type}:${req.params.value}`, TTL.baselineDetail, () =>
      getBaseline(req.params.type, req.params.value)
    );
    res.json({ success: true, message: 'Baseline loaded', data, errors: null });
  } catch (err) {
    const code = err.statusCode || 500;
    res.status(code).json({ success: false, message: err.message, data: null, errors: [err.message] });
  }
};

aisoc2Controller.peerGroups = async (req, res) => {
  try {
    const window = dashboardRange(req);
    const { page, limit } = parsePagination(req.query);
    const cacheKey = `peer-groups:${window.key}:${page}:${limit}`;
    if (String(req.query.fresh || '') === '1') invalidate(cacheKey);
    const data = await cached(cacheKey, TTL.peerGroups, () => listPeerGroups({ range: window, page, limit }), {
      staleMs: 0,
    });
    sendPagedPayload(res, 'Peer groups loaded', data, data.total, page, limit);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message, data: null, errors: [err.message] });
  }
};

aisoc2Controller.peerGroupById = async (req, res) => {
  try {
    const window = dashboardRange(req);
    const data = await cached(`peer-group:${req.params.id}:${window.key}`, TTL.peerGroupDetail, () =>
      getPeerGroup(req.params.id, { range: window })
    );
    res.json({ success: true, message: 'Peer group loaded', data, errors: null });
  } catch (err) {
    const code = err.statusCode || 500;
    res.status(code).json({ success: false, message: err.message, data: null, errors: [err.message] });
  }
};

module.exports = aisoc2Controller;
