const { healthSnapshot } = require('../Service/aisoc2/os');
const { cached, invalidate } = require('../Service/aisoc2/cache');
const { getDashboard } = require('../Service/aisoc2/dashboard');
const {
  listAlerts,
  listAlertsInWindow,
  listIncidentsInWindow,
  getAlert,
  getIncident,
  getHostContext,
  getUserContext,
  getIpContext,
} = require('../Service/aisoc2/alerts');
const { listBaselines, getBaseline } = require('../Service/aisoc2/baselines');
const { listPeerGroups, getPeerGroup } = require('../Service/aisoc2/peers');
const { getIngestStatus, listLogs } = require('../Service/aisoc2/ingest');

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

aisoc2Controller.noCacheHeaders = (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  next();
};

aisoc2Controller.apiHealth = async (_req, res) => {
  try {
    const os = await healthSnapshot();
    const ok = os.cluster !== 'red';
    res.status(ok ? 200 : 503).json({
      success: ok,
      message: ok ? 'ok' : 'OpenSearch degraded',
      data: { os, readOnly: true },
      errors: ok ? null : ['cluster check failed'],
    });
  } catch (err) {
    res.status(503).json({ success: false, message: err.message, data: null, errors: [err.message] });
  }
};

aisoc2Controller.health = (_req, res) => {
  res.json({ status: 'healthy', message: 'AI-SOC2 dashboard API is running' });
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
    const data = await listLogs({
      host: req.query.host,
      since: req.query.since,
      limit: req.query.limit,
    });
    res.json({ success: true, message: 'Logs loaded', data, errors: null });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message, data: null, errors: [err.message] });
  }
};

aisoc2Controller.dashboard = async (req, res) => {
  try {
    const range = ['24h', '7d', '30d'].includes(req.query.range) ? req.query.range : '24h';
    if (String(req.query.fresh || '') === '1') invalidate(`dashboard:${range}`);
    const ttl = range === '30d' ? 30000 : range === '7d' ? 15000 : 2000;
    const data = await cached(`dashboard:${range}`, ttl, () => getDashboard(range), { staleMs: 0 });
    res.json({ success: true, message: 'Dashboard loaded', data, errors: null });
  } catch (err) {
    console.error('dashboard', err);
    res.status(500).json({ success: false, message: err.message, data: null, errors: [err.message] });
  }
};

aisoc2Controller.alerts = async (req, res) => {
  try {
    if (req.query.from || req.query.heatmapDay != null) {
      const data = await listAlertsInWindow({
        from: req.query.from ? String(req.query.from) : undefined,
        to: req.query.to ? String(req.query.to) : undefined,
        heatmapDay: req.query.heatmapDay,
        heatmapHour: req.query.heatmapHour,
        range: req.query.range ? String(req.query.range) : '7d',
        limit: req.query.limit,
      });
      return res.json({ success: true, message: 'Alerts loaded', data, errors: null });
    }
    const q = {
      range: req.query.range,
      module: req.query.module,
      unreviewed: req.query.unreviewed,
      entity: req.query.entity,
      mitre: req.query.mitre,
      limit: req.query.limit,
      kpiKey: req.query.kpiKey,
    };
    const key = `alerts:${q.range || ''}:${q.module || ''}:${q.unreviewed || ''}:${q.entity || ''}:${q.mitre || ''}:${q.kpiKey || ''}:${q.limit || ''}`;
    if (String(req.query.fresh || '') === '1') invalidate(key);
    const data = await cached(key, TTL.alerts, () => listAlerts(q), { staleMs: 0 });
    res.json({ success: true, message: 'Alerts loaded', data, errors: null });
  } catch (err) {
    const code = err.statusCode || 500;
    res.status(code).json({ success: false, message: err.message, data: null, errors: [err.message] });
  }
};

aisoc2Controller.incidents = async (req, res) => {
  try {
    if (!req.query.from) {
      return res.status(400).json({
        success: false,
        message: 'from is required',
        data: null,
        errors: ['from is required'],
      });
    }
    const data = await listIncidentsInWindow({
      from: String(req.query.from),
      to: req.query.to ? String(req.query.to) : undefined,
      limit: req.query.limit,
    });
    res.json({ success: true, message: 'Incidents loaded', data, errors: null });
  } catch (err) {
    const code = err.statusCode || 500;
    res.status(code).json({ success: false, message: err.message, data: null, errors: [err.message] });
  }
};

aisoc2Controller.incidentById = async (req, res) => {
  try {
    const range = req.query.range || '24h';
    const data = await cached(`incident:${req.params.id}:${range}`, TTL.incident, () =>
      getIncident(req.params.id, { range })
    );
    res.json({ success: true, message: 'Incident loaded', data, errors: null });
  } catch (err) {
    const code = err.statusCode || 500;
    res.status(code).json({ success: false, message: err.message, data: null, errors: [err.message] });
  }
};

aisoc2Controller.alertById = async (req, res) => {
  try {
    const range = ['24h', '7d', '30d'].includes(req.query.range) ? req.query.range : '24h';
    const data = await cached(`alert:${req.params.id}:${range}`, TTL.alertDetail, () =>
      getAlert(req.params.id, { range })
    );
    res.json({ success: true, message: 'Alert loaded', data, errors: null });
  } catch (err) {
    const code = err.statusCode || 500;
    res.status(code).json({ success: false, message: err.message, data: null, errors: [err.message] });
  }
};

aisoc2Controller.hostContext = async (req, res) => {
  try {
    const range = ['24h', '7d', '30d'].includes(req.query.range) ? req.query.range : '24h';
    const data = await cached(`host:${req.params.hostname}:${range}`, TTL.alertDetail, () =>
      getHostContext(req.params.hostname, { range })
    );
    res.json({ success: true, message: 'Host context', data, errors: null });
  } catch (err) {
    const code = err.statusCode || 500;
    res.status(code).json({ success: false, message: err.message, data: null, errors: [err.message] });
  }
};

aisoc2Controller.userContext = async (req, res) => {
  try {
    const range = ['24h', '7d', '30d'].includes(req.query.range) ? req.query.range : '24h';
    const data = await cached(`user:${req.params.username}:${range}`, TTL.alertDetail, () =>
      getUserContext(req.params.username, { range })
    );
    res.json({ success: true, message: 'User context', data, errors: null });
  } catch (err) {
    const code = err.statusCode || 500;
    res.status(code).json({ success: false, message: err.message, data: null, errors: [err.message] });
  }
};

aisoc2Controller.ipContext = async (req, res) => {
  try {
    const range = ['24h', '7d', '30d'].includes(req.query.range) ? req.query.range : '24h';
    const data = await cached(`ip:${req.params.ip}:${range}`, TTL.alertDetail, () =>
      getIpContext(req.params.ip, { range })
    );
    res.json({ success: true, message: 'IP context', data, errors: null });
  } catch (err) {
    const code = err.statusCode || 500;
    res.status(code).json({ success: false, message: err.message, data: null, errors: [err.message] });
  }
};

aisoc2Controller.baselines = async (req, res) => {
  try {
    const range = req.query.range || '24h';
    const data = await cached(`baselines:${range}`, TTL.baselines, () => listBaselines({ range }));
    res.json({ success: true, message: 'Baselines loaded', data, errors: null });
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
    const range = req.query.range || '24h';
    const data = await cached(`peer-groups:${range}`, TTL.peerGroups, () => listPeerGroups({ range }));
    res.json({ success: true, message: 'Peer groups loaded', data, errors: null });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message, data: null, errors: [err.message] });
  }
};

aisoc2Controller.peerGroupById = async (req, res) => {
  try {
    const range = req.query.range || '24h';
    const data = await cached(`peer-group:${req.params.id}:${range}`, TTL.peerGroupDetail, () =>
      getPeerGroup(req.params.id, { range })
    );
    res.json({ success: true, message: 'Peer group loaded', data, errors: null });
  } catch (err) {
    const code = err.statusCode || 500;
    res.status(code).json({ success: false, message: err.message, data: null, errors: [err.message] });
  }
};

module.exports = aisoc2Controller;
