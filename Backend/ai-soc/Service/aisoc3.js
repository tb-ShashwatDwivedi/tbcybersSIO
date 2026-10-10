const aisoc3Service = {}

const aiSocOpenSearchClient = require('../Utils/opensearch');
const { mapDetectionHitToAlert } = require('./aisoc3/mapDetectionAlert');

const detectionsIndex = () =>
    process.env.NG_SIEM_DETECTIONS_INDEX || 'tbsiem-detections-v8';

function detectionTimeFilter(date_from, date_to) {
    return {
        range: {
            '@timestamp': {
                gte: date_from,
                lte: date_to,
                format: 'strict_date_optional_time'
            }
        }
    };
}

const UNUSUAL_USER_MODULES = ['behavior_analysis', 'peer_group_analysis'];

function unusualUserActivitiesFilter(date_from, date_to, { module } = {}) {
    const filter = [
        detectionTimeFilter(date_from, date_to),
        { term: { entity_type: 'user' } }
    ];
    const mod = String(module || '').trim().toLowerCase();
    if (mod) {
        filter.push({ term: { module: mod } });
    } else {
        filter.push({ terms: { module: UNUSUAL_USER_MODULES } });
    }
    return filter;
}

function highRiskRareEventsFilter(date_from, date_to, { severity } = {}) {
    const filter = [
        detectionTimeFilter(date_from, date_to),
        { term: { module: 'event_rarity' } }
    ];
    const sev = String(severity || 'high').trim().toLowerCase();
    if (sev) {
        filter.push({ term: { severity: sev } });
    }
    return filter;
}

const BRUTE_FORCE_DETECTORS = [
    'sequence_auth_failure_then_success',
    'sequence_authentication_flow',
    'sequence_suspicious_workflow:bruteforce_then_lateral',
    'behavior_login_failure_ratio',
    'robotic_credential_stuffing',
    'robotic_scripted_login',
    'robotic_account_enumeration'
];

function appendSeverityAndDetector(filter, { severity, detector_name } = {}) {
    const detector = String(detector_name || '').trim();
    if (detector) {
        filter.push({ term: { detector_name: detector } });
    }
    const sev = String(severity || '').trim().toLowerCase();
    if (sev) {
        filter.push({ term: { severity: sev } });
    }
    return filter;
}

function bruteForceDetectionsFilter(date_from, date_to, opts = {}) {
    const filter = [detectionTimeFilter(date_from, date_to)];
    const detector = String(opts.detector_name || '').trim();
    if (detector) {
        filter.push({ term: { detector_name: detector } });
    } else {
        filter.push({ terms: { detector_name: BRUTE_FORCE_DETECTORS } });
    }
    return appendSeverityAndDetector(filter, opts);
}

function privilegeEscalationDetectionsFilter(date_from, date_to, opts = {}) {
    const filter = [
        detectionTimeFilter(date_from, date_to),
        { term: { 'evidence.mitre_tactic.keyword': 'privilege-escalation' } }
    ];
    return appendSeverityAndDetector(filter, opts);
}

function mitreTaggedQuery(date_from, date_to) {
    return {
        bool: {
            filter: [
                detectionTimeFilter(date_from, date_to),
                { exists: { field: 'evidence.mitre_technique' } }
            ]
        }
    };
}

function bucketCount(b) {
    return Number(b?.doc_count) || 0;
}

function mitreTaggedTotalFromTechniquesAgg(techniquesAgg) {
    let n = 0;
    for (const b of techniquesAgg?.buckets || []) n += bucketCount(b);
    n += Number(techniquesAgg?.sum_other_doc_count) || 0;
    return n;
}

function mitreTaggedTotalFromTacticsAgg(byTacticAgg) {
    let n = 0;
    for (const b of byTacticAgg?.buckets || []) {
        const name = String(b.key || '').trim();
        if (!name || name === 'unknown') continue;
        n += bucketCount(b);
    }
    n += Number(byTacticAgg?.sum_other_doc_count) || 0;
    return n;
}

function rollupMitreTechniquesFromAgg(agg, limit = 50) {
    const out = [];
    for (const b of agg?.buckets || []) {
        const techniqueId = String(b.key || '').trim();
        if (!techniqueId) continue;
        const tactic = b.tactic?.buckets?.[0]?.key || 'unknown';
        out.push({
            techniqueId,
            name: techniqueId,
            tactic,
            count: bucketCount(b)
        });
    }
    return out.sort((a, b) => b.count - a.count).slice(0, limit);
}

function countDistinctMitreTactics(byTacticAgg) {
    let n = 0;
    for (const b of byTacticAgg?.buckets || []) {
        const name = String(b.key || '').trim();
        if (!name || name === 'unknown') continue;
        n += 1;
    }
    if (Number(byTacticAgg?.sum_other_doc_count) > 0) n += 1;
    return n;
}

function rollupMitreTacticsFromAgg(byTacticAgg, limit = 12) {
    const out = [];
    for (const b of byTacticAgg?.buckets || []) {
        const name = String(b.key || '').trim();
        if (!name || name === 'unknown') continue;
        const techniqueIds = (b.techniques?.buckets || [])
            .map((t) => String(t.key || '').trim())
            .filter(Boolean);
        out.push({
            name,
            count: bucketCount(b),
            techniqueCount: techniqueIds.length,
            techniqueIds
        });
    }
    return out.sort((a, b) => b.count - a.count).slice(0, limit);
}

aisoc3Service.getModelBasedActiveAlert = async (date_to, date_from, severity) => {
    try {
        const filter = [
            {
                range: {
                    '@timestamp': {
                        gte: date_from,
                        lte: date_to,
                        format: 'strict_date_optional_time'
                    }
                }
            }
        ];
        if (severity) {
            filter.push({ term: { severity: String(severity).toLowerCase() } });
        }
        const result = await aiSocOpenSearchClient.count({
            index:
                process.env.NG_SIEM_DETECTIONS_INDEX ||
                'tbsiem-detections-v8',
            body: {
                query: { bool: { filter } }
            }
        });

        console.log(severity ? `Severity: ${severity}` : 'All severities', 'Detection count:', result.body.count);

        return result?.body?.count ?? 0;
    } catch (error) {
        console.error(
            'Error counting active detections:',
            error
        );
        throw error;
    }
};


aisoc3Service.getModelBasedActiveAlertDrilldown = async ({
    date_from,
    date_to,
    detector_name,
    severity,
    page = 0,
    limit = 50
}) => {
    try {
        const filter = [
            {
                range: {
                    '@timestamp': {
                        gte: date_from,
                        lte: date_to,
                        format: 'strict_date_optional_time'
                    }
                }
            }
        ];
        if (detector_name) {
            filter.push({ term: { detector_name: String(detector_name) } });
        }
        if (severity) {
            filter.push({ term: { severity: String(severity).toLowerCase() } });
        }

        const result = await aiSocOpenSearchClient.search({
            index: process.env.NG_SIEM_DETECTIONS_INDEX || 'tbsiem-detections-v8',
            body: {
                query: { bool: { filter } },
                sort: [{ '@timestamp': { order: 'desc' } }],
                from: page * limit,
                size: limit,
                track_total_hits: true
            }
        });

        const hits = result?.body?.hits?.hits ?? [];
        const total = result?.body?.hits?.total?.value ?? 0;

        // Keep your existing alerts.map() logic here
        const alerts = hits.map(mapDetectionHitToAlert);

        return {
            data: alerts,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
                hasSearch: false,
                searchQuery: '',
                pageStart: total ? page * limit : 0,
                pageEnd: page * limit + alerts.length
            }
        };
    } catch (error) {
        console.error('Error getting active detection drilldown:', error);
        throw error;
    }
};

aisoc3Service.getRiskyUsers = async (date_to, date_from, entity_type) => {
    try {
        const filter = [
            {
                range: {
                    '@timestamp': {
                        gte: date_from,
                        lte: date_to,
                        format: 'strict_date_optional_time'
                    }
                }
            }
        ];

        if (entity_type) {
            filter.push({
                term: {
                    entity_type: String(entity_type).toLowerCase()
                }
            });
        }

        const result = await aiSocOpenSearchClient.count({
            index: process.env.NG_SIEM_RISK_INDEX || 'tbsiem-risk-v8',
            body: {
                query: {
                    bool: { filter }
                }
            }
        });

        return result?.body?.count ?? 0;
    } catch (error) {
        console.error('Error getting risky users:', error);
        throw error;
    }
};

aisoc3Service.getMitreTechniquesCount = async (date_from, date_to) => {
    try {
        const result = await aiSocOpenSearchClient.search({
            index: detectionsIndex(),
            body: {
                size: 0,
                track_total_hits: true,
                query: mitreTaggedQuery(date_from, date_to),
                aggs: {
                    distinct_techniques: {
                        cardinality: {
                            field: 'evidence.mitre_technique.keyword'
                        }
                    }
                }
            }
        });

        const taggedAlerts = result?.body?.hits?.total?.value ?? 0;
        const distinctTechniques =
            result?.body?.aggregations?.distinct_techniques?.value ?? 0;

        return { taggedAlerts, distinctTechniques };
    } catch (error) {
        console.error('Error counting MITRE techniques:', error);
        throw error;
    }
};

function mitreTacticTaggedQuery(date_from, date_to) {
    return {
        bool: {
            filter: [
                detectionTimeFilter(date_from, date_to),
                { exists: { field: 'evidence.mitre_tactic' } }
            ],
            must_not: [{ term: { 'evidence.mitre_tactic.keyword': 'unknown' } }]
        }
    };
}

aisoc3Service.getMitreTacticsCount = async (date_from, date_to) => {
    try {
        const result = await aiSocOpenSearchClient.search({
            index: detectionsIndex(),
            body: {
                size: 0,
                track_total_hits: true,
                query: mitreTacticTaggedQuery(date_from, date_to),
                aggs: {
                    distinct_tactics: {
                        cardinality: {
                            field: 'evidence.mitre_tactic.keyword'
                        }
                    }
                }
            }
        });

        const taggedAlerts = result?.body?.hits?.total?.value ?? 0;
        const distinctTactics =
            result?.body?.aggregations?.distinct_tactics?.value ?? 0;

        return { taggedAlerts, distinctTactics };
    } catch (error) {
        console.error('Error counting MITRE tactics:', error);
        throw error;
    }
};

aisoc3Service.getMitreTechniques = async (date_from, date_to) => {
    try {
        const result = await aiSocOpenSearchClient.search({
            index: detectionsIndex(),
            body: {
                size: 0,
                query: mitreTaggedQuery(date_from, date_to),
                aggs: {
                    techniques: {
                        terms: {
                            field: 'evidence.mitre_technique.keyword',
                            size: 50
                        },
                        aggs: {
                            tactic: {
                                terms: {
                                    field: 'evidence.mitre_tactic.keyword',
                                    size: 1
                                }
                            }
                        }
                    },
                    distinct_techniques: {
                        cardinality: {
                            field: 'evidence.mitre_technique.keyword'
                        }
                    }
                }
            }
        });

        const techniquesAgg = result?.body?.aggregations?.techniques;
        const techniques = rollupMitreTechniquesFromAgg(techniquesAgg, 50);
        const taggedAlerts = mitreTaggedTotalFromTechniquesAgg(techniquesAgg);
        const distinctTechniques =
            result?.body?.aggregations?.distinct_techniques?.value ??
            techniques.length;

        return {
            taggedAlerts,
            distinctTechniques,
            tags: techniques.slice(0, 3).map((t) => t.techniqueId),
            techniques
        };
    } catch (error) {
        console.error('Error getting MITRE techniques:', error);
        throw error;
    }
};

aisoc3Service.getMitreTactics = async (date_from, date_to) => {
    try {
        const result = await aiSocOpenSearchClient.search({
            index: detectionsIndex(),
            body: {
                size: 0,
                query: mitreTaggedQuery(date_from, date_to),
                aggs: {
                    by_tactic: {
                        terms: {
                            field: 'evidence.mitre_tactic.keyword',
                            size: 30
                        },
                        aggs: {
                            techniques: {
                                terms: {
                                    field: 'evidence.mitre_technique.keyword',
                                    size: 100
                                }
                            }
                        }
                    }
                }
            }
        });

        const byTacticAgg = result?.body?.aggregations?.by_tactic;
        const tactics = rollupMitreTacticsFromAgg(byTacticAgg, 12);
        const taggedAlerts = mitreTaggedTotalFromTacticsAgg(byTacticAgg);
        const distinctTactics = countDistinctMitreTactics(byTacticAgg);

        return {
            taggedAlerts,
            distinctTactics,
            tags: tactics.slice(0, 3).map((t) => t.name),
            tactics
        };
    } catch (error) {
        console.error('Error getting MITRE tactics:', error);
        throw error;
    }
};

aisoc3Service.getUnusualUserActivitiesCount = async (date_from, date_to, module) => {
    try {
        const result = await aiSocOpenSearchClient.count({
            index: detectionsIndex(),
            body: {
                query: {
                    bool: {
                        filter: unusualUserActivitiesFilter(date_from, date_to, {
                            module
                        })
                    }
                }
            }
        });
        return result?.body?.count ?? 0;
    } catch (error) {
        console.error('Error counting unusual user activities:', error);
        throw error;
    }
};

aisoc3Service.getUnusualUserActivitiesDrilldown = async ({
    date_from,
    date_to,
    module,
    detector_name,
    severity,
    page = 0,
    limit = 50
}) => {
    try {
        const filter = unusualUserActivitiesFilter(date_from, date_to, { module });
        if (detector_name) {
            filter.push({ term: { detector_name: String(detector_name) } });
        }
        if (severity) {
            filter.push({ term: { severity: String(severity).toLowerCase() } });
        }

        const result = await aiSocOpenSearchClient.search({
            index: detectionsIndex(),
            body: {
                query: { bool: { filter } },
                sort: [{ '@timestamp': { order: 'desc' } }],
                from: page * limit,
                size: limit,
                track_total_hits: true
            }
        });

        const hits = result?.body?.hits?.hits ?? [];
        const total = result?.body?.hits?.total?.value ?? 0;
        const alerts = hits.map(mapDetectionHitToAlert);

        return {
            data: alerts,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
                hasSearch: false,
                searchQuery: '',
                pageStart: total ? page * limit : 0,
                pageEnd: page * limit + alerts.length
            }
        };
    } catch (error) {
        console.error('Error getting unusual user activities drilldown:', error);
        throw error;
    }
};

aisoc3Service.getHighRiskRareEventsCount = async (date_from, date_to, severity) => {
    try {
        const result = await aiSocOpenSearchClient.count({
            index: detectionsIndex(),
            body: {
                query: {
                    bool: {
                        filter: highRiskRareEventsFilter(date_from, date_to, {
                            severity
                        })
                    }
                }
            }
        });
        return result?.body?.count ?? 0;
    } catch (error) {
        console.error('Error counting high-risk rare events:', error);
        throw error;
    }
};

aisoc3Service.getHighRiskRareEventsDrilldown = async ({
    date_from,
    date_to,
    severity,
    detector_name,
    page = 0,
    limit = 50
}) => {
    try {
        const filter = highRiskRareEventsFilter(date_from, date_to, { severity });
        if (detector_name) {
            filter.push({ term: { detector_name: String(detector_name) } });
        }

        const result = await aiSocOpenSearchClient.search({
            index: detectionsIndex(),
            body: {
                query: { bool: { filter } },
                sort: [{ '@timestamp': { order: 'desc' } }],
                from: page * limit,
                size: limit,
                track_total_hits: true
            }
        });

        const hits = result?.body?.hits?.hits ?? [];
        const total = result?.body?.hits?.total?.value ?? 0;
        const alerts = hits.map(mapDetectionHitToAlert);

        return {
            data: alerts,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
                hasSearch: false,
                searchQuery: '',
                pageStart: total ? page * limit : 0,
                pageEnd: page * limit + alerts.length
            }
        };
    } catch (error) {
        console.error('Error getting high-risk rare events drilldown:', error);
        throw error;
    }
};

async function detectionDrilldown(filter, page = 0, limit = 50) {
    const result = await aiSocOpenSearchClient.search({
        index: detectionsIndex(),
        body: {
            query: { bool: { filter } },
            sort: [{ '@timestamp': { order: 'desc' } }],
            from: page * limit,
            size: limit,
            track_total_hits: true
        }
    });

    const hits = result?.body?.hits?.hits ?? [];
    const total = result?.body?.hits?.total?.value ?? 0;
    const alerts = hits.map(mapDetectionHitToAlert);

    return {
        data: alerts,
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
            hasSearch: false,
            searchQuery: '',
            pageStart: total ? page * limit : 0,
            pageEnd: page * limit + alerts.length
        }
    };
}

aisoc3Service.getBruteForceDetectionsCount = async (
    date_from,
    date_to,
    severity,
    detector_name
) => {
    try {
        const result = await aiSocOpenSearchClient.count({
            index: detectionsIndex(),
            body: {
                query: {
                    bool: {
                        filter: bruteForceDetectionsFilter(date_from, date_to, {
                            severity,
                            detector_name
                        })
                    }
                }
            }
        });
        return result?.body?.count ?? 0;
    } catch (error) {
        console.error('Error counting brute-force detections:', error);
        throw error;
    }
};

aisoc3Service.getBruteForceDetectionsDrilldown = async ({
    date_from,
    date_to,
    severity,
    detector_name,
    page = 0,
    limit = 50
}) => {
    try {
        const filter = bruteForceDetectionsFilter(date_from, date_to, {
            severity,
            detector_name
        });
        return detectionDrilldown(filter, page, limit);
    } catch (error) {
        console.error('Error getting brute-force detections drilldown:', error);
        throw error;
    }
};

aisoc3Service.getPrivilegeEscalationCount = async (
    date_from,
    date_to,
    severity,
    detector_name
) => {
    try {
        const result = await aiSocOpenSearchClient.count({
            index: detectionsIndex(),
            body: {
                query: {
                    bool: {
                        filter: privilegeEscalationDetectionsFilter(date_from, date_to, {
                            severity,
                            detector_name
                        })
                    }
                }
            }
        });
        return result?.body?.count ?? 0;
    } catch (error) {
        console.error('Error counting privilege escalation detections:', error);
        throw error;
    }
};

aisoc3Service.getPrivilegeEscalationDrilldown = async ({
    date_from,
    date_to,
    severity,
    detector_name,
    page = 0,
    limit = 50
}) => {
    try {
        const filter = privilegeEscalationDetectionsFilter(date_from, date_to, {
            severity,
            detector_name
        });
        return detectionDrilldown(filter, page, limit);
    } catch (error) {
        console.error('Error getting privilege escalation drilldown:', error);
        throw error;
    }
};

module.exports = aisoc3Service;