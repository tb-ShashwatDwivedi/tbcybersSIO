const { submitReview, ALLOWED_VERDICTS } = require('../aisoc2/alerts');

async function submitAlertReview(detectionId, body) {
    return submitReview(detectionId, {
        verdict: body.verdict,
        note: body.note,
        suppress: body.suppress,
        incident_id: body.incident_id
    });
}

module.exports = { submitAlertReview, ALLOWED_VERDICTS };
