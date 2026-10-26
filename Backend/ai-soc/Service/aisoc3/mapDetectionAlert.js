const {
    alertTitle,
    buildSummary,
    explainHowFired
} = require('../aisoc2/summary');
const { MODULE_BY_ID } = require('../aisoc2/modules');

function verdictFromDetection(d) {
    if (d?.analyst_verdict) return String(d.analyst_verdict).toLowerCase();
    const m = String(d?.analyst_action || '').match(/Reviewed \(([^)]+)\)/i);
    return m ? m[1].toLowerCase() : null;
}

function reviewedDetection(d) {
    return Boolean(d?.analyst_action || d?.analyst_verdict);
}

function mapDetectionHitToAlert({ _id, _source }) {
    const d = { id: _id, ...(_source ?? {}) };
    const severity = d.severity;
    const det = { ...d, severity };

    return {
        id: d.id,
        time: d['@timestamp'] || d.event_time,
        module: d.module,
        category: MODULE_BY_ID[d.module]?.category || d.module,
        detector_name: d.detector_name,
        entity_type: d.entity_type,
        entity_value: d.entity_value,
        severity,
        score: d.score,
        confidence_score: d.confidence_score,
        title: alertTitle(det),
        summary: buildSummary(det),
        howFired: explainHowFired(det),
        self_baseline_consistent: Boolean(
            d.self_baseline_consistent ?? d.self_baseline_capped
        ),
        risk_applied: Boolean(
            d.risk_applied ??
                (d.score_plane === 'risk' || d.risk_score != null)
        ),
        verdict: verdictFromDetection(d),
        reviewed: reviewedDetection(d),
        kpiMatch: true
    };
}

module.exports = { mapDetectionHitToAlert };
