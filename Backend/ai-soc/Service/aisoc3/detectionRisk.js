const { INDICES } = require('../aisoc2/indices');
const { searchIndex, sourceHits } = require('./opensearchUtil');

const RISK_SOURCE = [
    'source_detection_id',
    'entity_type',
    'entity_value',
    'detector_name',
    'risk_score',
    'risk_level',
    'confidence_score',
    'self_baseline_consistent',
    'score_breakdown',
    'signal_class'
];

function riskKey(et, ev, det) {
    return `${et || ''}|${ev || ''}|${det || ''}`;
}

function applyRisk(det, risk) {
    if (!risk) return det;
    const score = risk.risk_score != null ? risk.risk_score : det.score;
    const severity = risk.risk_level || det.severity;
    const confidence =
        risk.confidence_score != null
            ? risk.confidence_score
            : det.confidence_score;
    return {
        ...det,
        score,
        severity,
        confidence_score: confidence,
        raw_score: det.score,
        raw_severity: det.severity,
        self_baseline_consistent: Boolean(risk.self_baseline_consistent),
        score_breakdown: risk.score_breakdown || det.score_breakdown,
        signal_class: risk.signal_class || det.signal_class,
        risk_applied: true
    };
}

async function loadRiskForDetections(dets) {
    const rows = (dets || []).filter((d) => d && d.id);
    if (!rows.length) return new Map();
    const byId = new Map();
    const byPair = new Map();
    try {
        const bySource = await searchIndex(INDICES.risk, {
            size: Math.min(rows.length, 50),
            query: {
                terms: { source_detection_id: rows.map((d) => d.id) }
            },
            sort: [{ '@timestamp': 'desc' }],
            _source: RISK_SOURCE
        });
        for (const r of sourceHits(bySource)) {
            if (r.source_detection_id && !byId.has(r.source_detection_id)) {
                byId.set(r.source_detection_id, r);
            }
            const k = riskKey(r.entity_type, r.entity_value, r.detector_name);
            if (!byPair.has(k)) byPair.set(k, r);
        }
    } catch {
        return byId;
    }
    const out = new Map();
    for (const d of rows) {
        const hit =
            byId.get(d.id) ||
            byPair.get(riskKey(d.entity_type, d.entity_value, d.detector_name));
        if (hit) out.set(d.id, hit);
    }
    return out;
}

module.exports = { applyRisk, loadRiskForDetections };
