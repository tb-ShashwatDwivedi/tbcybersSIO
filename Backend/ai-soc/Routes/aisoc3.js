const aisoc3Router = require('express').Router();
const aisoc3Controller = require('../Controllers/aisoc3');

aisoc3Router.get('/model-based-active-alert', aisoc3Controller.getModelBasedActiveAlert);
aisoc3Router.get('/model-based-active-alert/drilldown', aisoc3Controller.getModelBasedActiveAlertDrilldown);
aisoc3Router.get('/alerts/:id', aisoc3Controller.getAlertInvestigation);
aisoc3Router.post('/alerts/:id/review', aisoc3Controller.submitAlertReview);

aisoc3Router.get('/risky', aisoc3Controller.getRiskyUsers);
aisoc3Router.get('/risky/drilldown', aisoc3Controller.getRiskyUsersDrilldown);
aisoc3Router.get('/risky/entity-profile', aisoc3Controller.getRiskyEntityProfile);
aisoc3Router.get(
    '/detection-confidence-summary',
    aisoc3Controller.getDetectionConfidenceSummary
);
aisoc3Router.get(
    '/detection-summary',
    aisoc3Controller.getDetectionConfidenceSummary
);
aisoc3Router.get(
    '/security-alert-trend',
    aisoc3Controller.getSecurityAlertTrend
);

aisoc3Router.get('/mitre-techniques/count', aisoc3Controller.getMitreTechniquesCount);
aisoc3Router.get('/mitre-techniques/drilldown', aisoc3Controller.getMitreTechniquesDrilldown);
aisoc3Router.get('/mitre-techniques', aisoc3Controller.getMitreTechniques);
aisoc3Router.get('/mitre-tactics/count', aisoc3Controller.getMitreTacticsCount);
aisoc3Router.get('/mitre-tactics/drilldown', aisoc3Controller.getMitreTacticsDrilldown);
aisoc3Router.get('/mitre-tactics', aisoc3Controller.getMitreTactics);
aisoc3Router.get(
    '/unusual-user-activities/count',
    aisoc3Controller.getUnusualUserActivitiesCount
);
aisoc3Router.get(
    '/unusual-user-activities/drilldown',
    aisoc3Controller.getUnusualUserActivitiesDrilldown
);
aisoc3Router.get(
    '/high-risk-rare-events/count',
    aisoc3Controller.getHighRiskRareEventsCount
);
aisoc3Router.get(
    '/high-risk-rare-events/drilldown',
    aisoc3Controller.getHighRiskRareEventsDrilldown
);
aisoc3Router.get(
    '/brute-force-detections/count',
    aisoc3Controller.getBruteForceDetectionsCount
);
aisoc3Router.get(
    '/brute-force-detections/drilldown',
    aisoc3Controller.getBruteForceDetectionsDrilldown
);
aisoc3Router.get(
    '/privilege-escalation/count',
    aisoc3Controller.getPrivilegeEscalationCount
);
aisoc3Router.get(
    '/privilege-escalation/drilldown',
    aisoc3Controller.getPrivilegeEscalationDrilldown
);

module.exports = aisoc3Router;