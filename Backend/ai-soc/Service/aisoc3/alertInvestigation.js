const { getAlert } = require('../aisoc2/alerts');
const { fetchRelatedAlerts } = require('./relatedAlerts');

/** Investigation drawer payload for a detection id (parity with v2 GET /api/alerts/:id). */
async function getAlertInvestigation(detectionId, window) {
    const detail = await getAlert(detectionId, { range: window });
    const relatedAlerts = await fetchRelatedAlerts(detail, window, {
        excludeId: detail?.id || detail?.detection?.id || detectionId
    });
    return { ...detail, relatedAlerts };
}

module.exports = { getAlertInvestigation };
