const aiSocOpenSearchClient = require("../Utils/opensearch");
const logger = console;
const RARE_SCORE_THRESHOLD = 80;
const EXTREME_RARE_SCORE_THRESHOLD = 95;

// Prefer detector-catalog (correct names) over stale tbsiem-detectors-v8.
function getDetectorCatalogIndex() {
    return (
        process.env.DETECTOR_CATALOG_INDEX_NAME ||
        process.env.DETECTORS_INDEX_NAME
    );
}

const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;

// OpenSearch treats bare YYYY-MM-DD as midnight UTC, so date_to=YYYY-MM-DD
// would exclude the selected day unless we expand to end-of-day.
function normalizeDateBound(value, bound) {
    if (value == null || value === '') return value;
    const raw = String(value).trim();
    if (!DATE_ONLY_RE.test(raw)) return raw;
    return bound === 'to'
        ? `${raw}T23:59:59.999Z`
        : `${raw}T00:00:00.000Z`;
}

function buildDateRangeQuery(date_from, date_to, dateField = '@timestamp') {
    if (!date_from && !date_to) return null;
    const range = {};
    if (date_from) range.gte = normalizeDateBound(date_from, 'from');
    if (date_to) range.lte = normalizeDateBound(date_to, 'to');
    return { range: { [dateField]: range } };
}

function withDateFilter(query, date_from, date_to, dateField = '@timestamp') {
    const dateRange = buildDateRangeQuery(date_from, date_to, dateField);
    if (!dateRange) return query;

    if (!query) {
        return { bool: { filter: [dateRange] } };
    }

    if (query.bool) {
        return {
            bool: {
                ...query.bool,
                filter: [...(query.bool.filter || []), dateRange]
            }
        };
    }

    return {
        bool: {
            must: [query],
            filter: [dateRange]
        }
    };
}

// Rarity entity cards: apply dashboard date range to @timestamp, collapse to
// one hit per entity, and return distinct count via cardinality agg.
async function searchRareEntities(entityType, date_from, date_to) {
    return (
        await aiSocOpenSearchClient.search({
            index: process.env.RARITY_INDEX_NAME,
            body: {
                size: 20,
                track_total_hits: true,
                _source: [
                    '@timestamp',
                    'entity_value',
                    'occurrences',
                    'historical_average',
                    'rarity_score'
                ],
                query: withDateFilter({
                    bool: {
                        must: [
                            { term: { entity_type: entityType } },
                            {
                                range: {
                                    rarity_score: { gte: RARE_SCORE_THRESHOLD }
                                }
                            }
                        ]
                    }
                }, date_from, date_to),
                sort: [{ rarity_score: { order: 'desc' } }],
                collapse: { field: 'entity_value' },
                aggs: {
                    distinct_entities: {
                        cardinality: { field: 'entity_value' }
                    }
                }
            }
        })
    ).body;
}

async function searchTopAnomalousEntities(entityType, bucketsKey, date_from, date_to) {
    return (
        await aiSocOpenSearchClient.search({
            index: process.env.ENTITY_RISK_INDEX_NAME,
            body: {
                size: 0,
                track_total_hits: true,
                query: withDateFilter({
                    term: { entity_type: entityType }
                }, date_from, date_to),
                aggs: {
                    unique_entities: {
                        cardinality: { field: 'entity_value' }
                    },
                    [bucketsKey]: {
                        terms: {
                            field: 'entity_value',
                            size: 10,
                            order: { max_risk: 'desc' }
                        },
                        aggs: {
                            max_risk: { max: { field: 'risk_score' } },
                            max_anomalies: { max: { field: 'anomaly_count' } }
                        }
                    }
                }
            }
        })
    ).body;
}

const aisocService = {};
aisocService.AverageRarityScore = async (date_from, date_to) => {
    try {
        const query = withDateFilter(null, date_from, date_to);

        const response = await aiSocOpenSearchClient.search({
            index: process.env.RARITY_INDEX_NAME,
            body: {
                size: 0,
                track_total_hits: true,
                ...(query && { query }),
                aggs: {
                    avg_rarity: {
                        avg: {
                            field: 'rarity_score'
                        }
                    }
                }
            }
        });

        return response.body;
    } catch (error) {
        logger.error('Error in AverageRarityScore:', error);
        throw error;
    }
};

aisocService.RareEventsCount = async (date_from, date_to) => {
    try {
        const query = withDateFilter({
            range: {
                rarity_score: {
                    gte: RARE_SCORE_THRESHOLD
                }
            }
        }, date_from, date_to);
        return (
            await aiSocOpenSearchClient.count({
                index: process.env.RARITY_INDEX_NAME,
                ...(query && { body: { query } })
            })
        ).body;
    } catch (error) {
        logger.error('Error in RareEventsCount:', error);
        throw error;
    }
};
aisocService.ExtremelyRareEvents = async (date_from, date_to) => {
    return (
        await aiSocOpenSearchClient.search({
            index: process.env.RARITY_INDEX_NAME,
            body: {
                size: 20,
                track_total_hits: true,
                _source: [
                    '@timestamp',
                    'entity_type',
                    'entity_value',
                    'occurrences',
                    'historical_average',
                    'rarity_score'
                ],
                query: withDateFilter({
                    range: {
                        rarity_score: {
                            gte: EXTREME_RARE_SCORE_THRESHOLD
                        }
                    }
                }, date_from, date_to),
                sort: [
                    {
                        rarity_score: {
                            order: "desc"
                        }
                    }
                ],
                collapse: { field: 'entity_value' }
            }
        })
    ).body;
};

aisocService.RareUsers = async (date_from, date_to) =>
    searchRareEntities('user', date_from, date_to);

aisocService.RareHosts = async (date_from, date_to) =>
    searchRareEntities('host', date_from, date_to);

aisocService.RareProcesses = async (date_from, date_to) =>
    searchRareEntities('process', date_from, date_to);

aisocService.RareIPs = async (date_from, date_to) =>
    searchRareEntities('source_ip', date_from, date_to);

aisocService.HostBaselines = async (date_from, date_to) => {
    const query = withDateFilter(null, date_from, date_to, 'last_seen');
    return (
        await aiSocOpenSearchClient.count({
            index: process.env.HOST_BASELINE_INDEX_NAME,
            ...(query && { body: { query } })
        })
    ).body;
};

aisocService.IPBaselines = async (date_from, date_to) => {
    const query = withDateFilter(null, date_from, date_to, 'last_seen');
    return (
        await aiSocOpenSearchClient.count({
            index: process.env.IP_BASELINE_INDEX_NAME,
            ...(query && { body: { query } })
        })
    ).body;
};

aisocService.ProcessBaselines = async (date_from, date_to) => {
    const query = withDateFilter(null, date_from, date_to, 'last_seen');
    return (
        await aiSocOpenSearchClient.count({
            index: process.env.PROCESS_BASELINE_INDEX_NAME,
            ...(query && { body: { query } })
        })
    ).body;
};

aisocService.TotalAnomaliesDetected = async (date_from, date_to) => {
    const query = withDateFilter(null, date_from, date_to);

    return (
        await aiSocOpenSearchClient.count({
            index: process.env.ANOMALIES_INDEX_NAME,
            ...(query && { body: { query } })
        })
    ).body;
};
aisocService.AverageAnomalyScore = async (date_from, date_to) => {
    const query = withDateFilter(null, date_from, date_to);
    return (
        await aiSocOpenSearchClient.search({
            index: process.env.ANOMALIES_INDEX_NAME,
            body: {
                size: 0,
                track_total_hits: true,
                ...(query && { query }),
                aggs: {
                    avg_anomaly_score: {
                        avg: {
                            field: "anomaly_score"
                        }
                    }
                }
            }
        })
    ).body;
};

aisocService.HighConfidenceAnomalies = async (date_from, date_to) => {
    return (
        await aiSocOpenSearchClient.count({
            index: process.env.ANOMALIES_INDEX_NAME,
            body: {
                query: withDateFilter({
                    range: {
                        confidence: {
                            gte: 80
                        }
                    }
                }, date_from, date_to)
            }
        })
    ).body;
};

aisocService.TopAnomalousUsers = async (date_from, date_to) =>
    searchTopAnomalousEntities('user', 'top_users', date_from, date_to);

aisocService.TopAnomalousHosts = async (date_from, date_to) =>
    searchTopAnomalousEntities('host', 'top_hosts', date_from, date_to);

aisocService.TopAnomalousProcesses = async (date_from, date_to) =>
    searchTopAnomalousEntities('process', 'top_processes', date_from, date_to);

aisocService.RiskDistribution = async (date_from, date_to) => {
    const query = withDateFilter(null, date_from, date_to);
    return (
        await aiSocOpenSearchClient.search({
            index: process.env.RISK_INDEX_NAME,
            body: {
                size: 0,
                track_total_hits: true,
                ...(query && { query }),
                aggs: {
                    risk_distribution: {
                        terms: {
                            field: "risk_level",
                            size: 10
                        }
                    }
                }
            }
        })
    ).body;
};

aisocService.TopRiskUsers = async (date_from, date_to) => {
    return (
        await aiSocOpenSearchClient.search({
            index: process.env.RISK_INDEX_NAME,
            body: {
                size: 0,
                track_total_hits: true,
                query: withDateFilter({
                    term: {
                        entity_type: "user"
                    }
                }, date_from, date_to),
                aggs: {
                    unique_entities: {
                        cardinality: { field: "entity_value" }
                    },
                    users: {
                        terms: {
                            field: "entity_value",
                            size: 10,
                            order: {
                                max_risk: "desc"
                            }
                        },
                        aggs: {
                            max_risk: {
                                max: {
                                    field: "risk_score"
                                }
                            }
                        }
                    }
                }
            }
        })
    ).body;
};

aisocService.TopRiskHosts = async (date_from, date_to) => {
    return (
        await aiSocOpenSearchClient.search({
            index: process.env.RISK_INDEX_NAME,
            body: {
                track_total_hits: true,
                size: 0,
                query: withDateFilter({
                    term: { entity_type: "host" }
                }, date_from, date_to),
                aggs: {
                    unique_entities: {
                        cardinality: { field: "entity_value" }
                    },
                    hosts: {
                        terms: {
                            field: "entity_value",
                            size: 10,
                            order: { max_risk: "desc" }
                        },
                        aggs: {
                            max_risk: {
                                max: {
                                    field: "risk_score"
                                }
                            }
                        }
                    }
                }
            }
        })
    ).body;
};

aisocService.TopRiskProcesses = async (date_from, date_to) => {
    return (
        await aiSocOpenSearchClient.search({
            index: process.env.RISK_INDEX_NAME,
            body: {
                size: 0,
                track_total_hits: true,
                query: withDateFilter({
                    term: { entity_type: "process" }
                }, date_from, date_to),
                aggs: {
                    unique_entities: {
                        cardinality: { field: "entity_value" }
                    },
                    processes: {
                        terms: {
                            field: "entity_value",
                            size: 10,
                            order: { max_risk: "desc" }
                        },
                        aggs: {
                            max_risk: {
                                max: {
                                    field: "risk_score"
                                }
                            }
                        }
                    }
                }
            }
        })
    ).body;
};

aisocService.TopRiskEntities = async (date_from, date_to) => {
    const query = withDateFilter(null, date_from, date_to);
    return (
        await aiSocOpenSearchClient.search({
            index: process.env.ENTITY_RISK_INDEX_NAME,
            body: {
                size: 10,
                track_total_hits: true,
                ...(query && { query }),
                _source: [
                    "entity_type",
                    "entity_value",
                    "risk_score",
                    "risk_level",
                    "anomaly_count",
                    "rarity_score"
                ],
                sort: [
                    {
                        risk_score: {
                            order: "desc"
                        }
                    }
                ],
                collapse: { field: "entity_value" },
                aggs: {
                    unique_entities: {
                        cardinality: {
                            field: "entity_value"
                        }
                    }
                }
            }
        })
    ).body;
};

aisocService.DetectorPerformance = async (date_from, date_to) => {
    const catalogResponse = await aiSocOpenSearchClient.search({
        index: getDetectorCatalogIndex(),
        body: {
            size: 100,
            _source: ["detector_id", "detector_name", "detector_category", "entity_type"]
        }
    });
    const catalogDetectors = (catalogResponse.body.hits?.hits || [])
        .map((hit) => hit._source)
        .filter((source) => source?.detector_id);
    const catalogById = Object.fromEntries(
        catalogDetectors.map((source) => [source.detector_id, source])
    );
    const catalogIds = catalogDetectors.map((source) => source.detector_id);

    if (catalogIds.length === 0) {
        return {
            hits: { total: { value: 0, relation: "eq" }, hits: [] },
            aggregations: { detectors: { buckets: [] } }
        };
    }

    // Restrict to catalog detector IDs only (ignore stale/orphan anomaly detector_ids).
    const activeResponse = await aiSocOpenSearchClient.search({
        index: process.env.ANOMALIES_INDEX_NAME,
        body: {
            size: 0,
            track_total_hits: true,
            query: withDateFilter({
                terms: { detector_id: catalogIds }
            }, date_from, date_to),
            aggs: {
                detectors: {
                    terms: {
                        field: "detector_id",
                        size: catalogIds.length
                    },
                    aggs: {
                        name: {
                            terms: {
                                field: "detector_name",
                                size: 1
                            }
                        },
                        avg_score: {
                            avg: {
                                field: "anomaly_score"
                            }
                        },
                        avg_conf: {
                            avg: {
                                field: "confidence"
                            }
                        },
                        high_conf: {
                            filter: {
                                range: {
                                    confidence: { gte: 80 }
                                }
                            }
                        }
                    }
                }
            }
        }
    });

    const activeById = Object.fromEntries(
        (activeResponse.body.aggregations?.detectors?.buckets || []).map((bucket) => [
            bucket.key,
            bucket
        ])
    );

    const buckets = catalogDetectors
        .map((catalog) => {
            const bucket = activeById[catalog.detector_id];
            const detectorName =
                bucket?.name?.buckets?.[0]?.key ||
                catalog.detector_name ||
                catalog.detector_id;
            return {
                key: detectorName,
                detector_id: catalog.detector_id,
                detector_name: detectorName,
                detector_category: catalog.detector_category || null,
                entity_type: catalog.entity_type || null,
                doc_count: bucket?.doc_count || 0,
                avg_score: { value: bucket?.avg_score?.value ?? null },
                avg_conf: { value: bucket?.avg_conf?.value ?? null },
                high_conf: { doc_count: bucket?.high_conf?.doc_count || 0 }
            };
        })
        .sort((left, right) => right.doc_count - left.doc_count);

    return {
        hits: activeResponse.body.hits,
        aggregations: {
            detectors: {
                buckets
            }
        }
    };
};

aisocService.DetectorCoverage = async (date_from, date_to) => {
    const catalogResponse = await aiSocOpenSearchClient.search({
        index: getDetectorCatalogIndex(),
        body: {
            size: 100,
            _source: ["detector_id", "detector_name"]
        }
    });

    const catalogHits = catalogResponse.body.hits?.hits || [];
    const catalogDetectorIds = catalogHits
        .map((hit) => hit._source?.detector_id)
        .filter(Boolean);
    const totalDetectors = catalogDetectorIds.length;
    const uniqueDetectorNames = new Set(
        catalogHits
            .map((hit) => hit._source?.detector_name)
            .filter(Boolean)
    ).size;

    if (totalDetectors === 0) {
        return {
            active_detectors: 0,
            total_detectors: 0,
            unique_detector_names: 0,
            coverage: 0
        };
    }

    const activeResponse = await aiSocOpenSearchClient.search({
        index: process.env.ANOMALIES_INDEX_NAME,
        body: {
            size: 0,
            track_total_hits: true,
            query: withDateFilter({
                terms: { detector_id: catalogDetectorIds }
            }, date_from, date_to),
            aggs: {
                active_detectors: {
                    terms: {
                        field: "detector_id",
                        size: 20
                    }
                },
                active_count: {
                    cardinality: {
                        field: "detector_id"
                    }
                }
            }
        }
    });

    const activeDetectors =
        activeResponse.body.aggregations?.active_count?.value ||
        (activeResponse.body.aggregations?.active_detectors?.buckets || []).length;

    const coverage =
        totalDetectors > 0
            ? Number(((activeDetectors / totalDetectors) * 100).toFixed(2))
            : 0;

    return {
        active_detectors: activeDetectors,
        total_detectors: totalDetectors,
        unique_detector_names: uniqueDetectorNames,
        coverage
    };
};

aisocService.AICconfidenceScore = async (date_from, date_to) => {
    const query = withDateFilter(null, date_from, date_to);
    return (
        await aiSocOpenSearchClient.search({
            index: process.env.RISK_INDEX_NAME,
            body: {
                size: 0,
                track_total_hits: true,
                ...(query && { query }),
                aggs: {
                    avg_confidence: {
                        avg: {
                            field: "confidence_score"
                        }
                    }
                }
            }
        })
    ).body;
};

aisocService.DetectionEfficiency = async (date_from, date_to) => {
    // efficiency = (high-confidence anomalies / total anomalies) * 100
    const highConfidenceQuery = withDateFilter({
        range: { confidence: { gte: 80 } }
    }, date_from, date_to);
    const anomaliesQuery = withDateFilter(null, date_from, date_to);

    const highConfidence = await aiSocOpenSearchClient.count({
        index: process.env.ANOMALIES_INDEX_NAME,
        ...(highConfidenceQuery && { body: { query: highConfidenceQuery } })
    });

    const anomalies = await aiSocOpenSearchClient.count({
        index: process.env.ANOMALIES_INDEX_NAME,
        ...(anomaliesQuery && { body: { query: anomaliesQuery } })
    });

    const highConfidenceCount = highConfidence.body.count;
    const anomalyCount = anomalies.body.count;

    return {
        high_confidence_count: highConfidenceCount,
        anomaly_count: anomalyCount,
        // legacy alias kept for older UI builds
        incident_count: highConfidenceCount,
        efficiency:
            anomalyCount > 0
                ? Number(((highConfidenceCount / anomalyCount) * 100).toFixed(2))
                : 0
    };
};

aisocService.LoginAttempts = async (date_from, date_to) => {
    const query = withDateFilter(null, date_from, date_to);

    const response = await aiSocOpenSearchClient.search({
        index: process.env.LOGIN_ATTEMPTS_INDEX_NAME,
        body: {
            size: 0,
            track_total_hits: true,
            ...(query && { query }),
            aggs: {
                total_logins: {
                    value_count: {
                        field: '@timestamp'
                    }
                },
                unique_users: {
                    cardinality: {
                        field: 'user.name',
                        precision_threshold: 40000
                    }
                },
                users: {
                    // Must cover all users in-window; size:100 truncated 7d/30d to 100
                    // and made the KPI look like 100 instead of unique_users.
                    terms: {
                        field: 'user.name',
                        size: 10000
                    },
                    aggs: {
                        hours: {
                            terms: {
                                field: 'feature.hour',
                                size: 24,
                                order: {
                                    _key: 'asc'
                                }
                            }
                        }
                    }
                }
            }
        }
    });

    const buckets = response.body.aggregations?.users?.buckets || [];
    const sumOther = response.body.aggregations?.users?.sum_other_doc_count || 0;
    const cardinalityUsers = response.body.aggregations?.unique_users?.value || 0;
    // Prefer exact bucket count when the terms agg is complete.
    const uniqueUsers = sumOther === 0 ? buckets.length : cardinalityUsers;
    const totalEvents =
        response.body.aggregations?.total_logins?.value ||
        response.body.hits?.total?.value ||
        0;

    return {
        // Compat alias for older UI mappers (Array.isArray(raw.data))
        data: buckets,
        buckets,
        unique_users: uniqueUsers,
        total_events: totalEvents,
        hits: response.body.hits,
        aggregations: response.body.aggregations
    };
};

module.exports = aisocService;