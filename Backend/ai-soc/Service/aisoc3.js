const aisoc3Service = {}

const aiSocOpenSearchClient = require('../Utils/opensearch');
const { mapDetectionHitToAlert } = require('./aisoc3/mapDetectionAlert');
const { mitreName } = require('./aisoc3/mitreNames');
const { buildMitreMustClause } = require('./aisoc2/mitreQuery');
const { reviewableDetectionMustNot } = require('./aisoc2/alertFilters');

const HIGH_CONFIDENCE_MIN_SCORE = 50;

const detectionsIndex = () =>
    process.env.NG_SIEM_DETECTIONS_INDEX || 'tbsiem-detections-v8';

/** aisoc3 only — v2 dashboard still defaults RISKY_ENTITY_MIN_SCORE to 30 */
const AISOC3_RISKY_MIN_SCORE =
    Number(process.env.AISOC3_RISKY_MIN_SCORE) || 40;

const RISKY_IP_ENTITY_TYPES = [
    'source_ip',
    'destination_ip'
];

const entityRiskIndex = () =>
    process.env.NG_SIEM_ENTITY_RISK_INDEX || 'tbsiem-entity-risk-v8';

const featuresIndex = () =>
    process.env.NG_SIEM_FEATURES_INDEX || 'tbsiem-features-v8';

function osSearchBody(body) {
    return { track_total_hits: true, ...body };
}

async function countQuery(index, query) {
    const result = await aiSocOpenSearchClient.search({
        index,
        body: osSearchBody({ size: 0, query })
    });
    return hitsTotal(result?.body);
}

function hitsTotal(body) {
    const total = body?.hits?.total;
    if (total == null) return 0;
    if (typeof total === 'number') return total;
    return Number(total.value) || 0;
}

/** Ingest time newest first; `_id` when many rows share one @timestamp. */
function detectionDrilldownSort() {
    return [
        { '@timestamp': { order: 'desc' } },
        { _id: { order: 'desc' } }
    ];
}

function drilldownPagination(page, limit, total, rowCount) {
    return {
        page,
        limit,
        total,
        totalPages: total ? Math.ceil(total / limit) : 0,
        hasSearch: false,
        searchQuery: '',
        pageStart: total ? page * limit : 0,
        pageEnd: page * limit + rowCount
    };
}

function paginateList(items, page = 0, limit = 50) {
    const safePage = Math.max(0, Number(page) || 0);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 50));
    const list = Array.isArray(items) ? items : [];
    const start = safePage * safeLimit;
    const pageItems = list.slice(start, start + safeLimit);
    return {
        items: pageItems,
        pagination: drilldownPagination(safePage, safeLimit, list.length, pageItems.length)
    };
}

const MITRE_TECHNIQUE_TERMS_SIZE = 500;
const MITRE_TACTIC_TERMS_SIZE = 50;

function mapEntityRiskHit(hit) {
    const s = hit._source || {};
    const score = Number(s.risk_score) || 0;
    return {
        id: hit._id,
        name: s.entity_value,
        entity_value: s.entity_value,
        entity_type: s.entity_type,
        score,
        risk_score: score,
        level: String(s.risk_level || '').toLowerCase(),
        risk_level: s.risk_level,
        detections: Number(s.detection_count) || 0,
        detection_count: s.detection_count,
        modules: s.modules || [],
        detectors_triggered: s.detectors_triggered || [],
        last_seen: s.last_seen,
        timestamp: s.last_seen
    };
}

function riskyEntityTypeFilter(entity_type) {
    const et = String(entity_type || '').trim().toLowerCase();
    if (!et) return null;
    if (et === 'ip') {
        return { terms: { entity_type: RISKY_IP_ENTITY_TYPES } };
    }
    return { term: { entity_type: et } };
}

/** Entity-risk roster — last_seen in window, risk_score ≥ AISOC3_RISKY_MIN_SCORE (40). */
function riskyFilter(date_from, date_to, entity_type) {
    const filter = [
        {
            range: {
                last_seen: {
                    gte: date_from,
                    lte: date_to,
                    format: 'strict_date_optional_time'
                }
            }
        },
        { range: { risk_score: { gte: AISOC3_RISKY_MIN_SCORE } } }
    ];
    const typeFilter = riskyEntityTypeFilter(entity_type);
    if (typeFilter) filter.push(typeFilter);
    return filter;
}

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
    filter.push(detectionSeverityClause(severity || 'high'));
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

const INFORMATIONAL_SEVERITY_LEVELS = ['informational', 'info'];

/** `severity` may be one level or a comma list (e.g. `critical,high` for KPI 08). */
function detectionSeverityClause(severity) {
    const levels = String(severity || '')
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
        .flatMap((s) =>
            s === 'informational' || s === 'info' ? INFORMATIONAL_SEVERITY_LEVELS : [s]
        );
    if (!levels.length) return null;
    if (levels.length === 1) return { term: { severity: levels[0] } };
    return { terms: { severity: [...new Set(levels)] } };
}

function appendSeverityAndDetector(filter, { severity, detector_name } = {}) {
    const detector = String(detector_name || '').trim();
    if (detector) {
        filter.push({ term: { detector_name: detector } });
    }
    const clause = detectionSeverityClause(severity);
    if (clause) filter.push(clause);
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

function severityCountsFromTerms(agg) {
    const out = { critical: 0, high: 0, medium: 0, low: 0, informational: 0 };
    for (const b of agg?.buckets || []) {
        const k = String(b.key || '').toLowerCase();
        const n = bucketCount(b);
        if (k === 'critical') out.critical += n;
        else if (k === 'high') out.high += n;
        else if (k === 'medium') out.medium += n;
        else if (k === 'low') out.low += n;
        else if (k === 'informational' || k === 'info') out.informational += n;
    }
    return out;
}

function reviewableDetectionsInWindowQuery(date_from, date_to) {
    return modelBasedDetectionsQuery(date_from, date_to);
}

function entityValueDetectionFilter(entity_type, entity_value) {
    const ev = String(entity_value || '').trim();
    const et = String(entity_type || '').trim().toLowerCase();
    if (ev && et === 'ip') {
        return {
            bool: {
                filter: [
                    { term: { entity_value: ev } },
                    { terms: { entity_type: RISKY_IP_ENTITY_TYPES } }
                ]
            }
        };
    }
    if (ev && et) {
        return {
            bool: {
                filter: [
                    { term: { entity_value: ev } },
                    { term: { entity_type: et } }
                ]
            }
        };
    }
    if (ev) return { term: { entity_value: ev } };
    if (et === 'ip') return { terms: { entity_type: RISKY_IP_ENTITY_TYPES } };
    if (et) return { term: { entity_type: et } };
    return null;
}

function modelBasedDetectionsQuery(
    date_from,
    date_to,
    { severity, detector_name, entity_type, entity_value } = {}
) {
    const filter = [detectionTimeFilter(date_from, date_to)];
    const sevClause = detectionSeverityClause(severity);
    if (sevClause) filter.push(sevClause);
    if (detector_name) {
        filter.push({ term: { detector_name: String(detector_name) } });
    }
    const entityClause = entityValueDetectionFilter(entity_type, entity_value);
    if (entityClause) filter.push(entityClause);
    return {
        bool: {
            filter,
            must_not: reviewableDetectionMustNot()
        }
    };
}

function bucketKeys(agg, keyField = 'key') {
    return (agg?.buckets || []).map((b) => ({
        name: String(b[keyField] || b.key || ''),
        count: bucketCount(b)
    }));
}

const IPV4_RE = /^\d{1,3}(\.\d{1,3}){3}$/;

function relatedIpsFromFeatureAggs(aggs) {
    const totals = new Map();
    const addBuckets = (agg) => {
        for (const b of agg?.buckets || []) {
            const ip = String(b.key || '').trim();
            if (!IPV4_RE.test(ip)) continue;
            totals.set(ip, (totals.get(ip) || 0) + bucketCount(b));
        }
    };
    addBuckets(aggs?.source_ips);
    addBuckets(aggs?.host_ips);
    addBuckets(aggs?.dest_ips);
    for (const hb of aggs?.hosts?.buckets || []) {
        addBuckets(hb.host_ip);
    }
    return [...totals.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([ip, count]) => ({ ip, count }));
}

function hostIpFromHostAggs(hostName, aggs) {
    const name = String(hostName || '').trim();
    if (!name) return null;
    const bucket = (aggs?.hosts?.buckets || []).find(
        (b) => String(b.key || '').trim() === name
    );
    for (const b of bucket?.host_ip?.buckets || []) {
        const ip = String(b.key || '').trim();
        if (IPV4_RE.test(ip)) return ip;
    }
    return null;
}

/** Primary IP for profile header: host → host.ip; user → busiest IP in window; ip entity → value. */
function pickEntityPrimaryIp(entityType, entityValue, aggs, relatedIps) {
    const et = String(entityType || '').trim().toLowerCase();
    const ev = String(entityValue || '').trim();
    if (!ev) return null;
    if (et === 'ip' || et === 'source_ip' || et === 'destination_ip' || et === 'host_ip') {
        return IPV4_RE.test(ev) ? ev : relatedIps[0]?.ip || null;
    }
    if (et === 'host') {
        return hostIpFromHostAggs(ev, aggs) || relatedIps[0]?.ip || null;
    }
    if (et === 'user') {
        return relatedIps[0]?.ip || null;
    }
    return relatedIps[0]?.ip || null;
}

function featureWindowFilter(date_from, date_to) {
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

async function hostIpsByName(hostNames, date_from, date_to) {
    const names = [...new Set(hostNames.map((n) => String(n || '').trim()).filter(Boolean))];
    if (!names.length) return new Map();
    const resp = await aiSocOpenSearchClient.search({
        index: featuresIndex(),
        body: osSearchBody({
            size: 0,
            query: {
                bool: {
                    filter: [featureWindowFilter(date_from, date_to), { terms: { 'host.name': names.slice(0, 50) } }]
                }
            },
            aggs: {
                hosts: {
                    terms: { field: 'host.name', size: Math.min(names.length, 50) },
                    aggs: { host_ip: { terms: { field: 'host.ip', size: 1 } } }
                }
            }
        })
    });
    const map = new Map();
    for (const b of resp?.body?.aggregations?.hosts?.buckets || []) {
        const ip = b.host_ip?.buckets?.[0]?.key;
        if (ip && IPV4_RE.test(String(ip))) map.set(String(b.key), String(ip));
    }
    return map;
}

async function userPrimaryIpsByName(userNames, date_from, date_to) {
    const names = [...new Set(userNames.map((n) => String(n || '').trim()).filter(Boolean))];
    if (!names.length) return new Map();
    const resp = await aiSocOpenSearchClient.search({
        index: featuresIndex(),
        body: osSearchBody({
            size: 0,
            query: {
                bool: {
                    filter: [featureWindowFilter(date_from, date_to), { terms: { 'user.name': names.slice(0, 50) } }]
                }
            },
            aggs: {
                users: {
                    terms: { field: 'user.name', size: Math.min(names.length, 50) },
                    aggs: {
                        host_ips: { terms: { field: 'host.ip', size: 1 } },
                        source_ips: { terms: { field: 'source.ip', size: 1 } }
                    }
                }
            }
        })
    });
    const map = new Map();
    for (const b of resp?.body?.aggregations?.users?.buckets || []) {
        const hi = b.host_ips?.buckets?.[0]?.key;
        const si = b.source_ips?.buckets?.[0]?.key;
        const ip =
            (hi && IPV4_RE.test(String(hi)) && String(hi)) ||
            (si && IPV4_RE.test(String(si)) && String(si)) ||
            null;
        if (ip) map.set(String(b.key), ip);
    }
    return map;
}

function trendHistogramInterval(date_from, date_to) {
    const from = Date.parse(date_from);
    const to = Date.parse(date_to);
    const spanMs =
        Number.isFinite(from) && Number.isFinite(to) && to > from
            ? to - from
            : 24 * 3600000;
    return spanMs > 36 * 3600000 ? '1d' : '1h';
}

function detectionTrendDateHist(date_from, date_to, field = '@timestamp') {
    const interval = trendHistogramInterval(date_from, date_to);
    const body = {
        field,
        min_doc_count: 0,
        extended_bounds: { min: date_from, max: date_to }
    };
    if (interval === '1d') body.calendar_interval = '1d';
    else body.fixed_interval = interval;
    return { date_histogram: body };
}

function sparkFromHistogram(hist) {
    return (hist?.buckets || []).map((b) => bucketCount(b));
}

function alertsTrendPercent(events) {
    const trend = events || [];
    if (trend.length < 2) return 0;
    let start = 0;
    while (start < trend.length - 1 && trend[start] === 0) start++;
    const sliced = trend.slice(start);
    if (sliced.length < 2) return 0;
    const mid = Math.floor(sliced.length / 2);
    if (mid < 1) return 0;
    const prev = sliced.slice(0, mid).reduce((a, b) => a + b, 0) / mid;
    const next =
        sliced.slice(mid).reduce((a, b) => a + b, 0) / (sliced.length - mid);
    if (prev === 0 || next === 0) return 0;
    const v = Math.round(((next - prev) / prev) * 1000) / 10;
    return Math.round(Math.max(-100, Math.min(100, v)) * 10) / 10;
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
        const name = mitreName(techniqueId);
        out.push({
            techniqueId,
            name,
            description: name,
            tactic,
            count: bucketCount(b)
        });
    }
    const sorted = out.sort((a, b) => b.count - a.count);
    if (limit == null) return sorted;
    return sorted.slice(0, limit);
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
    const sorted = out.sort((a, b) => b.count - a.count);
    if (limit == null) return sorted;
    return sorted.slice(0, limit);
}

aisoc3Service.getModelBasedActiveAlert = async (date_to, date_from, severity) => {
    try {
        const count = await countQuery(
            detectionsIndex(),
            modelBasedDetectionsQuery(date_from, date_to, { severity })
        );

        // console.log(severity ? `Severity: ${severity}` : 'All severities', 'Detection count:', count);

        return count;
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
    entity_type,
    entity_value,
    page = 0,
    limit = 50
}) => {
    try {
        return detectionDrilldown(
            modelBasedDetectionsQuery(date_from, date_to, {
                severity,
                detector_name,
                entity_type,
                entity_value
            }),
            page,
            limit
        );
    } catch (error) {
        console.error('Error getting active detection drilldown:', error.message);
        throw error;
    }
};

aisoc3Service.getRiskyUsers = async (date_to, date_from, entity_type) => {
    try {
        return countQuery(entityRiskIndex(), {
            bool: { filter: riskyFilter(date_from, date_to, entity_type) }
        });
    } catch (error) {
        console.error(`Error getting risky : ${entity_type}`, error);
        throw error;
    }
};

aisoc3Service.getRiskyEntityProfile = async ({
    date_from,
    date_to,
    entity_type,
    entity_value
}) => {
    try {
        const et = String(entity_type || 'user').trim().toLowerCase();
        const ev = String(entity_value || '').trim();
        if (!ev) {
            return { entity: null, related: { hosts: [], ips: [], users: [] }, alerts: [] };
        }

        const ipTypes = new Set(['ip', 'source_ip', 'destination_ip', 'host_ip']);
        const riskEt = ipTypes.has(et) ? 'ip' : et;
        const riskFilter = [
            ...riskyFilter(date_from, date_to, riskEt),
            { term: { entity_value: ev } }
        ];

        const detectionQuery = modelBasedDetectionsQuery(date_from, date_to, {
            entity_type: et,
            entity_value: ev
        });

        const featureMust = [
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
        if (et === 'user') {
            featureMust.push({ term: { 'user.name': ev } });
        } else if (et === 'host') {
            featureMust.push({ term: { 'host.name': ev } });
        } else if (ipTypes.has(et)) {
            featureMust.push({
                bool: {
                    should: [
                        { term: { 'source.ip': ev } },
                        { term: { 'destination.ip': ev } }
                    ],
                    minimum_should_match: 1
                }
            });
        }

        const [riskResp, detResp, featResp] = await Promise.all([
            aiSocOpenSearchClient.search({
                index: entityRiskIndex(),
                body: osSearchBody({
                    size: 1,
                    query: { bool: { filter: riskFilter } },
                    sort: [{ risk_score: { order: 'desc' } }],
                    _source: [
                        'entity_value',
                        'entity_type',
                        'risk_score',
                        'risk_level',
                        'detection_count',
                        'modules',
                        'detectors_triggered',
                        'last_seen'
                    ]
                })
            }),
            aiSocOpenSearchClient.search({
                index: detectionsIndex(),
                body: osSearchBody({
                    size: 25,
                    query: detectionQuery,
                    sort: detectionDrilldownSort()
                })
            }),
            aiSocOpenSearchClient
                .search({
                    index: featuresIndex(),
                    body: osSearchBody({
                        size: 0,
                        query: { bool: { filter: featureMust } },
                        aggs: {
                            hosts: {
                                terms: { field: 'host.name', size: 8 },
                                aggs: { host_ip: { terms: { field: 'host.ip', size: 2 } } }
                            },
                            users: { terms: { field: 'user.name', size: 8 } },
                            source_ips: { terms: { field: 'source.ip', size: 8 } },
                            host_ips: { terms: { field: 'host.ip', size: 8 } },
                            dest_ips: { terms: { field: 'destination.ip', size: 8 } }
                        }
                    })
                })
                .catch(() => ({ body: { aggregations: {} } }))
        ]);

        const riskHit = riskResp?.body?.hits?.hits?.[0];
        const entity = riskHit ? mapEntityRiskHit(riskHit) : {
            entity_value: ev,
            entity_type: et,
            name: ev,
            score: 0,
            risk_score: 0,
            level: '',
            modules: [],
            detectors_triggered: []
        };
        const entityWithIp = { ...entity };

        const alerts = (detResp?.body?.hits?.hits || []).map(mapDetectionHitToAlert);
        const aggs = featResp?.body?.aggregations || {};
        const hosts = bucketKeys(aggs.hosts);
        let ips = relatedIpsFromFeatureAggs(aggs);
        if (!ips.length && hosts.length) {
            const hostNames = hosts.map((h) => h.name).filter(Boolean);
            try {
                const ipResp = await aiSocOpenSearchClient.search({
                    index: featuresIndex(),
                    body: osSearchBody({
                        size: 0,
                        query: {
                            bool: {
                                filter: [
                                    {
                                        range: {
                                            '@timestamp': {
                                                gte: date_from,
                                                lte: date_to,
                                                format: 'strict_date_optional_time'
                                            }
                                        }
                                    },
                                    { terms: { 'host.name': hostNames.slice(0, 8) } }
                                ]
                            }
                        },
                        aggs: {
                            host_ips: { terms: { field: 'host.ip', size: 8 } },
                            source_ips: { terms: { field: 'source.ip', size: 8 } },
                            dest_ips: { terms: { field: 'destination.ip', size: 8 } }
                        }
                    })
                });
                ips = relatedIpsFromFeatureAggs(ipResp?.body?.aggregations || {});
            } catch {
                /* keep empty */
            }
        }

        entityWithIp.ip = pickEntityPrimaryIp(et, ev, aggs, ips);

        const liveScore = Math.max(0, ...(alerts || []).map((a) => Number(a.score) || 0));
        if (!Number(entityWithIp.risk_score) && liveScore > 0) {
            entityWithIp.score = entityWithIp.risk_score = Math.round(liveScore * 10) / 10;
            if (!entityWithIp.level) {
                entityWithIp.level = liveScore >= 70 ? 'high' : liveScore >= 50 ? 'medium' : 'low';
            }
        }

        return {
            entity: entityWithIp,
            related: {
                hosts,
                users: bucketKeys(aggs.users),
                ips
            },
            alertTotal: hitsTotal(detResp?.body),
            alerts
        };
    } catch (error) {
        console.error('Error getting risky entity profile:', error);
        throw error;
    }
};

aisoc3Service.getRiskyUsersDrilldown = async ({
    date_from,
    date_to,
    entity_type,
    page = 0,
    limit = 50
}) => {
    try {
        const safePage = Math.max(0, Number(page) || 0);
        const safeLimit = Math.min(100, Math.max(1, Number(limit) || 50));
        const filter = riskyFilter(date_from, date_to, entity_type);
        const result = await aiSocOpenSearchClient.search({
            index: entityRiskIndex(),
            body: osSearchBody({
                query: { bool: { filter } },
                sort: [
                    { risk_score: { order: 'desc' } },
                    { _id: { order: 'desc' } }
                ],
                from: safePage * safeLimit,
                size: safeLimit,
                _source: [
                    'entity_value',
                    'entity_type',
                    'risk_score',
                    'risk_level',
                    'detection_count',
                    'modules',
                    'detectors_triggered',
                    'last_seen'
                ]
            })
        });

        const hits = result?.body?.hits?.hits ?? [];
        const total = hitsTotal(result?.body);
        const rows = hits.map(mapEntityRiskHit);
        const rosterEt = String(entity_type || 'user').trim().toLowerCase();
        if (rows.length && (rosterEt === 'host' || rosterEt === 'user')) {
            try {
                const names = rows.map((r) => r.name).filter(Boolean);
                const ipMap =
                    rosterEt === 'host'
                        ? await hostIpsByName(names, date_from, date_to)
                        : await userPrimaryIpsByName(names, date_from, date_to);
                for (const row of rows) {
                    const ip = ipMap.get(row.name);
                    if (ip) row.ip = ip;
                }
            } catch {
                /* roster still works without ip */
            }
        }

        return {
            data: rows,
            pagination: drilldownPagination(safePage, safeLimit, total, rows.length)
        };
    } catch (error) {
        console.error(`Error getting risky users drilldown: ${entity_type}`, error);
        throw error;
    }
};

aisoc3Service.getMitreTechniquesCount = async (date_from, date_to) => {
    try {
        const result = await aiSocOpenSearchClient.search({
            index: detectionsIndex(),
            body: osSearchBody({
                size: 0,
                query: mitreTaggedQuery(date_from, date_to),
                aggs: {
                    distinct_techniques: {
                        cardinality: {
                            field: 'evidence.mitre_technique.keyword'
                        }
                    }
                }
            })
        });

        const taggedAlerts = hitsTotal(result?.body);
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
            body: osSearchBody({
                size: 0,
                query: mitreTacticTaggedQuery(date_from, date_to),
                aggs: {
                    distinct_tactics: {
                        cardinality: {
                            field: 'evidence.mitre_tactic.keyword'
                        }
                    }
                }
            })
        });

        const taggedAlerts = hitsTotal(result?.body);
        const distinctTactics =
            result?.body?.aggregations?.distinct_tactics?.value ?? 0;

        return { taggedAlerts, distinctTactics };
    } catch (error) {
        console.error('Error counting MITRE tactics:', error);
        throw error;
    }
};

aisoc3Service.getMitreTechniques = async (
    date_from,
    date_to,
    page = 0,
    limit = 50
) => {
    try {
        const result = await aiSocOpenSearchClient.search({
            index: detectionsIndex(),
            body: osSearchBody({
                size: 0,
                query: mitreTaggedQuery(date_from, date_to),
                aggs: {
                    techniques: {
                        terms: {
                            field: 'evidence.mitre_technique.keyword',
                            size: MITRE_TECHNIQUE_TERMS_SIZE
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
            })
        });

        const techniquesAgg = result?.body?.aggregations?.techniques;
        const allTechniques = rollupMitreTechniquesFromAgg(techniquesAgg, null);
        const taggedAlerts = hitsTotal(result?.body);
        const distinctTechniques =
            result?.body?.aggregations?.distinct_techniques?.value ??
            allTechniques.length;
        const { items: techniques, pagination } = paginateList(
            allTechniques,
            page,
            limit
        );

        return {
            taggedAlerts,
            distinctTechniques,
            tags: allTechniques.slice(0, 3).map((t) => t.techniqueId),
            techniques,
            pagination
        };
    } catch (error) {
        console.error('Error getting MITRE techniques:', error);
        throw error;
    }
};

aisoc3Service.getMitreTactics = async (date_from, date_to, page = 0, limit = 50) => {
    try {
        const result = await aiSocOpenSearchClient.search({
            index: detectionsIndex(),
            body: osSearchBody({
                size: 0,
                query: mitreTaggedQuery(date_from, date_to),
                aggs: {
                    by_tactic: {
                        terms: {
                            field: 'evidence.mitre_tactic.keyword',
                            size: MITRE_TACTIC_TERMS_SIZE
                        },
                        aggs: {
                            techniques: {
                                terms: {
                                    field: 'evidence.mitre_technique.keyword',
                                    size: 100
                                }
                            }
                        }
                    },
                    distinct_tactics: {
                        cardinality: {
                            field: 'evidence.mitre_tactic.keyword'
                        }
                    }
                }
            })
        });

        const byTacticAgg = result?.body?.aggregations?.by_tactic;
        const allTactics = rollupMitreTacticsFromAgg(byTacticAgg, null);
        const taggedAlerts = hitsTotal(result?.body);
        const distinctTactics =
            result?.body?.aggregations?.distinct_tactics?.value ??
            allTactics.length;
        const { items: tactics, pagination } = paginateList(allTactics, page, limit);

        return {
            taggedAlerts,
            distinctTactics,
            tags: allTactics.slice(0, 3).map((t) => t.name),
            tactics,
            pagination
        };
    } catch (error) {
        console.error('Error getting MITRE tactics:', error);
        throw error;
    }
};

aisoc3Service.getUnusualUserActivitiesCount = async (date_from, date_to, module) => {
    try {
        return countQuery(detectionsIndex(), {
            bool: {
                filter: unusualUserActivitiesFilter(date_from, date_to, { module })
            }
        });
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
        const sevClause = detectionSeverityClause(severity);
        if (sevClause) filter.push(sevClause);

        return detectionDrilldown(filter, page, limit);
    } catch (error) {
        console.error('Error getting unusual user activities drilldown:', error);
        throw error;
    }
};

aisoc3Service.getHighRiskRareEventsCount = async (date_from, date_to, severity) => {
    try {
        return countQuery(detectionsIndex(), {
            bool: {
                filter: highRiskRareEventsFilter(date_from, date_to, { severity })
            }
        });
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

        return detectionDrilldown(filter, page, limit);
    } catch (error) {
        console.error('Error getting high-risk rare events drilldown:', error);
        throw error;
    }
};

function parseMitreTechniqueIds(raw) {
    if (!raw) return [];
    if (Array.isArray(raw)) {
        return raw.map((x) => String(x || '').trim()).filter(Boolean);
    }
    return String(raw)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
}

function mitreDrilldownFilter(date_from, date_to, { mitre, mitre_techniques, severity, detector_name } = {}) {
    const filter = [detectionTimeFilter(date_from, date_to)];
    const ids = parseMitreTechniqueIds(mitre_techniques);
    const mitreClause = buildMitreMustClause(mitre, ids);
    if (!mitreClause) {
        const err = new Error('mitre or mitreTechniques is required');
        err.statusCode = 400;
        throw err;
    }
    filter.push(mitreClause);
    return appendSeverityAndDetector(filter, { severity, detector_name });
}

async function detectionDrilldown(queryOrFilter, page = 0, limit = 50) {
    const safePage = Math.max(0, Number(page) || 0);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 50));
    const query = Array.isArray(queryOrFilter)
        ? { bool: { filter: queryOrFilter } }
        : queryOrFilter;
    const result = await aiSocOpenSearchClient.search({
        index: detectionsIndex(),
        body: osSearchBody({
            query,
            sort: detectionDrilldownSort(),
            from: safePage * safeLimit,
            size: safeLimit
        })
    });

    const hits = result?.body?.hits?.hits ?? [];
    const total = hitsTotal(result?.body);
    const alerts = hits.map(mapDetectionHitToAlert);

    return {
        data: alerts,
        pagination: drilldownPagination(safePage, safeLimit, total, alerts.length)
    };
}

aisoc3Service.getBruteForceDetectionsCount = async (
    date_from,
    date_to,
    severity,
    detector_name
) => {
    try {
        return countQuery(detectionsIndex(), {
            bool: {
                filter: bruteForceDetectionsFilter(date_from, date_to, {
                    severity,
                    detector_name
                })
            }
        });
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
        return countQuery(detectionsIndex(), {
            bool: {
                filter: privilegeEscalationDetectionsFilter(date_from, date_to, {
                    severity,
                    detector_name
                })
            }
        });
    } catch (error) {
        console.error('Error counting privilege escalation detections:', error);
        throw error;
    }
};

aisoc3Service.getMitreDrilldown = async ({
    date_from,
    date_to,
    mitre,
    mitre_techniques,
    severity,
    detector_name,
    page = 0,
    limit = 50
}) => {
    try {
        const filter = mitreDrilldownFilter(date_from, date_to, {
            mitre,
            mitre_techniques,
            severity,
            detector_name
        });
        return detectionDrilldown(filter, page, limit);
    } catch (error) {
        console.error('Error getting MITRE drilldown:', error);
        throw error;
    }
};

/** Security Alert Trend KPI — reviewable detections, window on @timestamp. */
aisoc3Service.getSecurityAlertTrend = async (date_from, date_to) => {
    try {
        const interval = trendHistogramInterval(date_from, date_to);
        const result = await aiSocOpenSearchClient.search({
            index: detectionsIndex(),
            body: osSearchBody({
                size: 0,
                query: reviewableDetectionsInWindowQuery(date_from, date_to),
                aggs: {
                    timeline: detectionTrendDateHist(date_from, date_to)
                }
            })
        });

        const body = result?.body;
        const totalEvents = hitsTotal(body);
        const buckets = body?.aggregations?.timeline?.buckets || [];
        const events = sparkFromHistogram(body?.aggregations?.timeline);
        const eventsChart = buckets.map((b) => ({
            t: b.key,
            count: bucketCount(b)
        }));

        return {
            totalEvents,
            events,
            eventsChart,
            alertsTrendPercent: alertsTrendPercent(events),
            interval
        };
    } catch (error) {
        console.error('Error getting security alert trend:', error);
        throw error;
    }
};

/** Detection Summary — confidence_score on detections index (dashboard header parity). */
aisoc3Service.getDetectionConfidenceSummary = async (date_from, date_to) => {
    try {
        const result = await aiSocOpenSearchClient.search({
            index: detectionsIndex(),
            body: osSearchBody({
                size: 0,
                query: reviewableDetectionsInWindowQuery(date_from, date_to),
                aggs: {
                    high_conf: {
                        filter: {
                            range: {
                                confidence_score: { gte: HIGH_CONFIDENCE_MIN_SCORE }
                            }
                        }
                    },
                    severity_breakdown: {
                        terms: { field: 'severity', size: 10 }
                    }
                }
            })
        });

        const body = result?.body;
        const totalAlerts = hitsTotal(body);
        const highConfidenceAlerts = bucketCount(body?.aggregations?.high_conf);
        const highConfidenceRate =
            totalAlerts > 0
                ? Math.round((highConfidenceAlerts / totalAlerts) * 1000) / 10
                : 0;
        const severityBreakdown = severityCountsFromTerms(
            body?.aggregations?.severity_breakdown
        );
        const highSevShare =
            totalAlerts > 0
                ? Math.round(
                      ((Number(severityBreakdown.high) || 0) / totalAlerts) * 1000
                  ) / 10
                : 0;

        return {
            totalAlerts,
            highConfidenceAlerts,
            highConfidenceRate,
            highSevShare,
            severityBreakdown,
            confidenceThreshold: HIGH_CONFIDENCE_MIN_SCORE,
            accuracyLabel:
                highConfidenceRate >= 60
                    ? 'High Quality'
                    : highConfidenceRate >= 25
                      ? 'Moderate'
                      : 'Low Signal'
        };
    } catch (error) {
        console.error('Error getting detection confidence summary:', error);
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

/** Reconciliation / regression — same query objects the dashboard uses. */
aisoc3Service.reconciliation = {
    detectionsIndex,
    entityRiskIndex,
    hitsTotal,
    countQuery,
    detectionSeverityClause,
    modelBasedDetectionsQuery,
    reviewableDetectionsInWindowQuery,
    unusualUserActivitiesFilter,
    highRiskRareEventsFilter,
    bruteForceDetectionsFilter,
    privilegeEscalationDetectionsFilter,
    mitreTaggedQuery,
    mitreTacticTaggedQuery,
    riskyFilter
};

module.exports = aisoc3Service;