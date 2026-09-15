/** Canonical OpenSearch field names aligned with current index mappings. */

const ANOMALY_CONFIDENCE_FIELD = 'confidence';
const ANOMALY_CONFIDENCE_LEGACY_FIELD = 'confidence_score';
const RISK_CONFIDENCE_FIELD = 'confidence_score';

const LOGIN_SUCCESS_STATUSES = ['Success', 'SUCCESS', 'Accepted'];
const LOGIN_FAILED_STATUSES = ['Failed', 'Failure', 'FAILURE'];

function highConfidenceAnomalyClause(threshold = 80) {
    return {
        bool: {
            should: [
                { range: { [ANOMALY_CONFIDENCE_FIELD]: { gte: threshold } } },
                { range: { [ANOMALY_CONFIDENCE_LEGACY_FIELD]: { gte: threshold } } }
            ],
            minimum_should_match: 1
        }
    };
}

function anomalyConfidenceAvgAgg() {
    return { avg: { field: ANOMALY_CONFIDENCE_FIELD } };
}

function readAnomalyConfidence(source) {
    if (!source) return null;
    return source[ANOMALY_CONFIDENCE_FIELD] ?? source[ANOMALY_CONFIDENCE_LEGACY_FIELD] ?? null;
}

function loginSuccessFilter() {
    return { terms: { 'authentication.status': LOGIN_SUCCESS_STATUSES } };
}

function loginFailedFilter() {
    return { terms: { 'authentication.status': LOGIN_FAILED_STATUSES } };
}

function baselineEventCount(source, baselineType) {
    if (!source) return null;
    const docCount = source._doc_count ?? source['transform._doc_count'] ?? null;

    if (baselineType === 'process') {
        return source.execution_count ?? source.event_count ?? docCount;
    }

    return source.event_count ?? source.execution_count ?? docCount;
}

module.exports = {
    ANOMALY_CONFIDENCE_FIELD,
    ANOMALY_CONFIDENCE_LEGACY_FIELD,
    RISK_CONFIDENCE_FIELD,
    LOGIN_SUCCESS_STATUSES,
    LOGIN_FAILED_STATUSES,
    highConfidenceAnomalyClause,
    anomalyConfidenceAvgAgg,
    readAnomalyConfidence,
    loginSuccessFilter,
    loginFailedFilter,
    baselineEventCount
};
