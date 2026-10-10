const aisoc2Router = require('express').Router();
const aisoc2Controller = require('../Controllers/aisoc2');

aisoc2Router.use('/api', aisoc2Controller.noCacheHeaders);
aisoc2Router.get('/api/health', aisoc2Controller.apiHealth);
aisoc2Router.get('/api/metrics/opensearch-indexing', aisoc2Controller.openSearchIndexing);
aisoc2Router.get('/api/metrics/opensearch-indexing/stream', aisoc2Controller.openSearchIndexingStream);

aisoc2Router.get('/api/ingest/status', aisoc2Controller.ingestStatus);
aisoc2Router.get('/api/ingest/logs', aisoc2Controller.ingestLogs);
aisoc2Router.get('/api/dashboard/summary', aisoc2Controller.dashboardSummary);
aisoc2Router.get('/api/dashboard/kpis/:moduleId', aisoc2Controller.dashboardKpiModule);
aisoc2Router.get('/api/dashboard/kpis', aisoc2Controller.dashboardKpis);
aisoc2Router.get('/api/dashboard/panels', aisoc2Controller.dashboardPanels);
aisoc2Router.get('/api/dashboard/security-kpis/:cardId', aisoc2Controller.securityKpiCard);
aisoc2Router.get('/api/dashboard/security-kpis', aisoc2Controller.securityKpis);
aisoc2Router.get('/api/dashboard/risky-users', aisoc2Controller.riskyUsers);
aisoc2Router.get('/api/dashboard/risky-hosts', aisoc2Controller.riskyHosts);
aisoc2Router.get('/api/dashboard/risky-ips', aisoc2Controller.riskyIps);
aisoc2Router.get('/api/dashboard', aisoc2Controller.dashboard);
aisoc2Router.get('/api/dashboard/hero/critical-alerts', aisoc2Controller.heroCriticalAlerts);
aisoc2Router.get('/api/alerts', aisoc2Controller.alerts);
aisoc2Router.get('/api/alerts/detectors', aisoc2Controller.alertDetectors);
aisoc2Router.get('/api/incidents', aisoc2Controller.incidents);
aisoc2Router.get('/api/incidents/:id', aisoc2Controller.incidentById);
aisoc2Router.get('/api/alerts/:id', aisoc2Controller.alertById);
aisoc2Router.post('/api/alerts/:id/review', aisoc2Controller.submitReview);
aisoc2Router.get('/api/hosts/:hostname', aisoc2Controller.hostContext);
aisoc2Router.get('/api/users/:username', aisoc2Controller.userContext);
aisoc2Router.get('/api/ips/:ip', aisoc2Controller.ipContext);
aisoc2Router.get('/api/baselines', aisoc2Controller.baselines);
aisoc2Router.get('/api/baselines/:type/:value', aisoc2Controller.baselineByTypeValue);
aisoc2Router.get('/api/peer-groups', aisoc2Controller.peerGroups);
aisoc2Router.get('/api/peer-groups/:id', aisoc2Controller.peerGroupById);

module.exports = aisoc2Router;
