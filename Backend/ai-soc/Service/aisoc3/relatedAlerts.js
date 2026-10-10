const aiSocOpenSearchClient = require('../../Utils/opensearch');
const { buildMitreMustClause } = require('../aisoc2/mitreQuery');
const { mapDetectionHitToAlert } = require('./mapDetectionAlert');

const DETECTIONS_INDEX =
    process.env.NG_SIEM_DETECTIONS_INDEX || 'tbsiem-detections-v8';

function mitreParentFromDetail(detail) {
    const raw = String(detail?.howFired?.mitre || '')
        .split('·')[0]
        .trim();
    if (!raw) return null;
    return raw.split('.')[0].trim() || null;
}

/** Same rules as v2 ReviewDrawer related list: MITRE parent technique, else same entity. */
async function fetchRelatedAlerts(
    detail,
    window,
    { excludeId, limit = 4, fetchSize = 8 } = {}
) {
    const gte = window?.gte || window?.from;
    const lte = window?.lte || window?.to;
    if (!gte || !lte) return [];

    const mitreParent = mitreParentFromDetail(detail);
    const entity = detail?.detection?.entity_value;
    const must = [];
    if (mitreParent) {
        const clause = buildMitreMustClause(null, [mitreParent]);
        if (clause) must.push(clause);
    } else if (entity) {
        must.push({ term: { entity_value: String(entity) } });
    } else {
        return [];
    }

    const filter = [
        {
            range: {
                '@timestamp': {
                    gte,
                    lte,
                    format: 'strict_date_optional_time'
                }
            }
        }
    ];

    const result = await aiSocOpenSearchClient.search({
        index: DETECTIONS_INDEX,
        body: {
            track_total_hits: true,
            query: { bool: { filter, must } },
            sort: [{ '@timestamp': { order: 'desc' } }],
            size: fetchSize
        }
    });

    const hits = result?.body?.hits?.hits ?? [];
    const id = excludeId || detail?.id || detail?.detection?.id;
    return hits
        .map(mapDetectionHitToAlert)
        .filter((a) => a.id !== id)
        .slice(0, limit);
}

module.exports = { fetchRelatedAlerts };
