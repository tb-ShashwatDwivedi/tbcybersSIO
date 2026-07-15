const aiSocOpenSearchClient = require("../Utils/opensearch");

function buildDateRangeQuery(date_from, date_to) {
    if (!date_from && !date_to) return null;
    const range = {};
    if (date_from) range.gte = date_from;
    if (date_to) range.lte = date_to;
    return { range: { '@timestamp': range } };
}

function withDateFilter(query, date_from, date_to) {
    const dateRange = buildDateRangeQuery(date_from, date_to);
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
        console.error('Error in AverageRarityScore:', error);
        throw error;
    }
};

aisocService.RareEventsCount = async (date_from, date_to) => {
    try {
        const query = withDateFilter(null, date_from, date_to);
        const response = await aiSocOpenSearchClient.search({
            index: process.env.RARITY_INDEX_NAME,
            body: {
                size: 0,
                track_total_hits: true,
                ...(query && { query }),
                aggs: {
                    count: {
                        value_count: {
                            field: '_id'
                        }
                    }
                }
            }
        });

        return response.body;
    } catch (error) {
        console.error('Error in RareEventsCount:', error);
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
                query: withDateFilter({
                    range: {
                        rarity_score: {
                            gte: 95
                        }
                    }
                }, date_from, date_to),
                sort: [
                    {
                        rarity_score: {
                            order: "desc"
                        }
                    }
                ]
            }
        })
    ).body;
};

aisocService.RareUsers = async (date_from, date_to) => {
    return (
        await aiSocOpenSearchClient.search({
            index: process.env.RARITY_INDEX_NAME,
            body: {
                track_total_hits: true,
                query: withDateFilter({
                    bool: {
                        must: [
                            { term: { entity_type: "user" } },
                            { range: { rarity_score: { gte: 80 } } }
                        ]
                    }
                }, date_from, date_to)
            }
        })
    ).body;
};

aisocService.RareHosts = async (date_from, date_to) => {
    return (
        await aiSocOpenSearchClient.search({
            index: process.env.RARITY_INDEX_NAME,
            body: {
                size: 20,
                track_total_hits: true,
                _source: [
                    "@timestamp",
                    "entity_value",
                    "occurrences",
                    "historical_average",
                    "rarity_score"
                ],
                query: withDateFilter({
                    term: {
                        entity_type: "host"
                    }
                }, date_from, date_to),
                sort: [
                    {
                        rarity_score: {
                            order: "desc"
                        }
                    }
                ]
            }
        })
    ).body;
};

aisocService.RareProcesses = async (date_from, date_to) => {
    return (
        await aiSocOpenSearchClient.search({
            index: process.env.RARITY_INDEX_NAME,
            body: {
                track_total_hits: true,
                query: withDateFilter({
                    bool: {
                        must: [
                            {
                                term: {
                                    entity_type: "process"
                                }
                            },
                            {
                                range: {
                                    rarity_score: {
                                        gte: 80
                                    }
                                }
                            }
                        ]
                    }
                }, date_from, date_to)
            }
        })
    ).body;
};

aisocService.RareIPs = async (date_from, date_to) => {
    return (
        await aiSocOpenSearchClient.search({
            index: process.env.RARITY_INDEX_NAME,
            body: {
                track_total_hits: true,
                size: 20,
                _source: [
                    "@timestamp",
                    "entity_value",
                    "occurrences",
                    "historical_average",
                    "rarity_score"
                ],
                query: withDateFilter({
                    term: {
                        entity_type: "source_ip"
                    }
                }, date_from, date_to),
                sort: [
                    {
                        rarity_score: {
                            order: "desc"
                        }
                    }
                ]
            }
        })
    ).body;
};

aisocService.HostBaselines = async (date_from, date_to) => {
    const query = withDateFilter(null, date_from, date_to);
    return (
        await aiSocOpenSearchClient.count({
            index: process.env.HOST_BASELINE_INDEX_NAME,
            ...(query && { body: {
                track_total_hits: true,
                query } })
        })
    ).body;
};

aisocService.IPBaselines = async (date_from, date_to) => {
    const query = withDateFilter(null, date_from, date_to);
    return (
        await aiSocOpenSearchClient.count({
            index: process.env.IP_BASELINE_INDEX_NAME,
            ...(query && { body: { track_total_hits: true, query } })
        })
    ).body;
};

aisocService.ProcessBaselines = async (date_from, date_to) => {
    const query = withDateFilter(null, date_from, date_to);
    return (
        await aiSocOpenSearchClient.count({
            index: process.env.PROCESS_BASELINE_INDEX_NAME,
            ...(query && { body: { track_total_hits: true, query } })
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
                            gt: 80
                        }
                    }
                }, date_from, date_to)
            }
        })
    ).body;
};

aisocService.TopAnomalousUsers = async (date_from, date_to) => {
    return (
        await aiSocOpenSearchClient.search({
            index: process.env.ANOMALIES_INDEX_NAME,
            body: {
                size: 0,
                track_total_hits: true,
                query: withDateFilter({
                    term: {
                        entity_type: "user"
                    }
                }, date_from, date_to),
                aggs: {
                    top_users: {
                        terms: {
                            field: "entity_value",
                            size: 10
                        }
                    }
                }
            }
        })
    ).body;
};

aisocService.TopAnomalousHosts = async (date_from, date_to) => {
    return (
        await aiSocOpenSearchClient.search({
            index: process.env.ANOMALIES_INDEX_NAME,
            body: {
                track_total_hits: true,
                size: 0,
                query: withDateFilter({
                    term: {
                        entity_type: "host"
                    }
                }, date_from, date_to),
                aggs: {
                    top_hosts: {
                        terms: {
                            field: "entity_value",
                            size: 10
                        }
                    }
                }
            }
        })
    ).body;
};

aisocService.TopAnomalousProcesses = async (date_from, date_to) => {
    return (
        await aiSocOpenSearchClient.search({
            index: process.env.ANOMALIES_INDEX_NAME,
            body: {
                size: 0,
                track_total_hits: true,
                query: withDateFilter({
                    term: {
                        entity_type: "process"
                    }
                }, date_from, date_to),
                aggs: {
                    top_processes: {
                        terms: {
                            field: "entity_value",
                            size: 10
                        }
                    }
                }
            }
        })
    ).body;
};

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
                    "risk_level"
                ],
                sort: [
                    {
                        risk_score: {
                            order: "desc"
                        }
                    }
                ]
            }
        })
    ).body;
};

aisocService.DetectorPerformance = async (date_from, date_to) => {
    const query = withDateFilter(null, date_from, date_to);
    return (
        await aiSocOpenSearchClient.search({
            index: process.env.ANOMALIES_INDEX_NAME,
            body: {
                size: 0,
                track_total_hits: true,
                ...(query && { query }),
                aggs: {
                    detectors: {
                        terms: {
                            field: "detector_name",
                            size: 50
                        },
                        aggs: {
                            avg_score: {
                                avg: {
                                    field: "anomaly_score"
                                }
                            }
                        }
                    }
                }
            }
        })
    ).body;
};

aisocService.DetectorCoverage = async (date_from, date_to) => {
    const query = withDateFilter(null, date_from, date_to);

    const activeResponse = await aiSocOpenSearchClient.search({
        index: process.env.ANOMALIES_INDEX_NAME,
        body: {
            size: 0,
            track_total_hits: true,
            ...(query && { query }),
            aggs: {
                active_detectors: {
                    cardinality: {
                        field: "detector_id" // use detector_id if already keyword
                    }
                }
            }
        }
    });

    const totalResponse = await aiSocOpenSearchClient.count({
        index: process.env.DETECTORS_INDEX_NAME
    });

    const activeDetectors =
        activeResponse.body.aggregations?.active_detectors?.value || 0;

    const totalDetectors = totalResponse.body.count || 0;

    const coverage =
        totalDetectors > 0
            ? Number(
                  ((activeDetectors / totalDetectors) * 100).toFixed(2)
              )
            : 0;

    return {
        active_detectors: activeDetectors,
        total_detectors: totalDetectors,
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
    const incidentsQuery = withDateFilter(null, date_from, date_to);
    const anomaliesQuery = withDateFilter(null, date_from, date_to);

    const incidents = await aiSocOpenSearchClient.count({
        index: process.env.INCIDENTS_INDEX_NAME,
        ...(incidentsQuery && { body: { query: incidentsQuery } })
    });

    const anomalies = await aiSocOpenSearchClient.count({
        index: process.env.ANOMALIES_INDEX_NAME,
        ...(anomaliesQuery && { body: { query: anomaliesQuery } })
    });

    const incidentCount = incidents.body.count;
    const anomalyCount = anomalies.body.count;

    return {
        incident_count: incidentCount,
        anomaly_count: anomalyCount,
        efficiency:
            anomalyCount > 0
                ? (incidentCount / anomalyCount) * 100
                : 0
    };
};

aisocService.LoginAttempts = async (date_from, date_to) => {
    const query = withDateFilter(null, date_from, date_to);

    const response = await aiSocOpenSearchClient.search({
        index: process.env.LOGIN_ATTEMPTS_INDEX_NAME,
        body: {
            size: 0,
            ...(query && { query }),
            aggs: {
                users: {
                    terms: {
                        field: 'user.name',
                        size: 100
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

    return response.body.aggregations?.users?.buckets || [];
};

module.exports = aisocService;