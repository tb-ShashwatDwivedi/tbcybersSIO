import { getData } from "./fetchApi";
import { API } from "./main";

export const threatHuntingDashboard = async (date_from, date_to) => {
    const response = await getData(API.THREAT_HUNTING_DASHBOARD, {
        date_from,
        date_to,
    });
    return response;
};

export const fetchSiemAgentsSummaryStatus = () =>
  getData(API.SIEM_AGENTS_SUMMARY_STATUS, {});

/** @param {'24h'|'7d'|'30d'|string} interval */
export const fetchSiemTopMitreAndAgents = (interval = '24h') => {
  const path = API.SIEM_TOP_MITRE_AND_AGENTS(interval);
  return getData(path, {});
};

/** @param {'24h'|'7d'|'30d'|string} interval */
export const fetchSiemFimEvents = (interval = '24h') => {
  const path = API.SIEM_FIM_EVENTS(interval);
  return getData(path, {});
};

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSiemMitreDashboard = (date_from, date_to) =>
  getData(API.SIEM_MITRE_ATTACK, { search: '', date_from, date_to });

/** @param {'24h'|'7d'|'30d'|string} interval */
export const fetchSiemFreqRules = async (interval = '24h') => {
  const path = API.SIEM_FREQ_RULES(interval);
  const raw = await getData(path, {});
  if (raw?.agent_details) return raw;
  if (raw?.data?.agent_details) return raw.data;
  return raw;
};


export const fetchPatchDeployKpi = async (queryParams = {}) => {
  const params =
    queryParams && typeof queryParams === 'object' && !Array.isArray(queryParams)
      ? queryParams
      : {};
  const response = await getData(API.DEPLOY_KPI, params);
  return response;
};

/** @param {{ interval?: string }} queryParams */
export const fetchVaScannerDashboardSummary = (queryParams = {}) =>
  getData(API.GET_VA_DASHBOARD_STATS, queryParams);

/** @param {{ interval?: string }} queryParams */
export const fetchVaScannerTimeline = (queryParams = {}) =>
  getData(API.VA_DASHBOARD_TOTAL_SCANS, queryParams);

/** @param {{ interval?: string }} queryParams */
export const fetchVaCybersioScannerSummary = (queryParams = {}) =>
  getData(API.VA_CYBERSIO_SCANNER_SUMMARY, queryParams);

/** @param {{ interval?: string }} queryParams */
export const fetchVaTopVulnerableAssets = (queryParams = {}) =>
  getData(API.VA_TOP_VULNERABLE_ASSETS, queryParams);



export const fetchPatchDeployChart = async (date_from, date_to, chart = 'failed_deploy') => {
  const path = API.DEPLOY_CHART(date_from, date_to, chart);
  const response = await getData(path, {});
  return response;
};

/** @param {string} startDate ISO datetime (UTC) @param {string} endDate ISO datetime (UTC) */
export const fetchSoarDashboardMttr = (startDate, endDate) =>
  getData(API.SOAR_DASHBOARD_MTTR, { startDate, endDate });

export const fetchSoarPlaybookExecutionOverview = (startDate, endDate) =>
  getData(API.SOAR_DASHBOARD_PLAYBOOK_OVERVIEW, { startDate, endDate });

export const fetchSoarResolutionRate = (startDate, endDate) =>
  getData(API.SOAR_DASHBOARD_RESOLUTION_RATE, { startDate, endDate });

export const fetchSoarExecutionModeOverview = (startDate, endDate) =>
  getData(API.SOAR_DASHBOARD_EXECUTION_MODE_OVERVIEW, { startDate, endDate });

export const fetchSoarIncidentsPerDay = (startDate, endDate) =>
  getData(API.SOAR_DASHBOARD_INCIDENTS_PER_DAY, { startDate, endDate });

export const fetchSoarCaseOverview = (startDate, endDate) =>
  getData(API.SOAR_DASHBOARD_CASE_OVERVIEW, { startDate, endDate });

export const fetchSoarIncidentSeverityCount = (startDate, endDate) =>
  getData(API.SOAR_DASHBOARD_INCIDENT_SEVERITY_COUNT, { startDate, endDate });

/** Unwrap `{ success, data: { ... } }` or return metrics object as-is. */
function unwrapSocApiPayload(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (
    raw.autonomous_response_rate != null
    || raw.human_intervention_required != null
    || raw.human_intervention != null
    || raw.incident_aging != null
  ) {
    return raw;
  }
  if (raw.data && typeof raw.data === 'object') {
    return unwrapSocApiPayload(raw.data);
  }
  return raw;
}

/** @param {string} startDate ISO datetime (UTC) @param {string} endDate ISO datetime (UTC) */
export const fetchSocAiEfficiencyMetrics = async (startDate, endDate) => {
  const raw = await getData(API.AI_SOC_EFFICIENCY_METRICS, { startDate, endDate });
  const data = unwrapSocApiPayload(raw);
  if (!data) return null;
  return {
    ...data,
    human_intervention_required:
      data.human_intervention_required ?? data.human_intervention,
  };
};

/** @param {string} startDate ISO datetime (UTC) @param {string} endDate ISO datetime (UTC) */
export const fetchSocAiIncidentsMetrics = async (startDate, endDate) => {
  const raw = await getData(API.AI_SOC_INCIDENTS_METRICS, { startDate, endDate });
  return unwrapSocApiPayload(raw);
};

function unwrapElasticsearchAggPayload(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.aggregations) return raw;
  if (raw.data?.aggregations) return raw.data;
  if (raw.data && typeof raw.data === 'object') return unwrapElasticsearchAggPayload(raw.data);
  return raw;
}

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiAverageRarityScore = async (date_from, date_to) => {
  const raw = await getData(API.AI_SOC_AVERAGE_RARITY_SCORE, { date_from, date_to });
  const data = unwrapElasticsearchAggPayload(raw);
  if (!data) return null;
  return {
    avgRarity: data.aggregations?.avg_rarity?.value ?? null,
    totalHits: data.hits?.total?.value ?? null,
  };
};

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiRareEventsCount = async (date_from, date_to) => {
  const raw = await getData(API.AI_SOC_RARE_EVENTS_COUNT, { date_from, date_to });
  const data = unwrapElasticsearchAggPayload(raw);
  if (!data) return null;
  return {
    count: data.aggregations?.count?.value ?? null,
    totalHits: data.hits?.total?.value ?? null,
  };
};

async function fetchSocAiRarityHits(apiPath, date_from, date_to) {
  const raw = await getData(apiPath, { date_from, date_to });
  const data = unwrapElasticsearchAggPayload(raw);
  if (!data) return null;
  const items = (data.hits?.hits || []).map((hit) => ({
    id: hit._id,
    entityValue: hit._source?.entity_value ?? '',
    entityType: hit._source?.entity_type ?? hit._source?.event_type ?? '',
    rarityScore: hit._source?.rarity_score ?? null,
    occurrences: hit._source?.occurrences ?? null,
    historicalAverage: hit._source?.historical_average ?? null,
  }));
  return {
    count: items.length,
    items,
  };
}

export const fetchSocAiExtremelyRareEvents = (date_from, date_to) =>
  fetchSocAiRarityHits(API.AI_SOC_EXTREMELY_RARE_EVENTS, date_from, date_to);

export const fetchSocAiRareUsers = (date_from, date_to) =>
  fetchSocAiRarityHits(API.AI_SOC_RARE_USERS, date_from, date_to);

export const fetchSocAiRareHosts = (date_from, date_to) =>
  fetchSocAiRarityHits(API.AI_SOC_RARE_HOSTS, date_from, date_to);

export const fetchSocAiRareProcesses = (date_from, date_to) =>
  fetchSocAiRarityHits(API.AI_SOC_RARE_PROCESSES, date_from, date_to);

export const fetchSocAiRareIPs = (date_from, date_to) =>
  fetchSocAiRarityHits(API.AI_SOC_RARE_IPS, date_from, date_to);

function unwrapAiSocDataPayload(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (
    raw.incident_count != null
    || raw.active_detectors != null
    || raw.coverage != null
    || raw.aggregations != null
  ) {
    return raw;
  }
  if (raw.data && typeof raw.data === 'object') return unwrapAiSocDataPayload(raw.data);
  return raw;
}

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiAIConfidenceScore = async (date_from, date_to) => {
  const raw = await getData(API.AI_SOC_AI_CONFIDENCE_SCORE, { date_from, date_to });
  const data = unwrapElasticsearchAggPayload(raw);
  if (!data) return null;
  return {
    avgConfidence: data.aggregations?.avg_confidence?.value ?? null,
    totalHits: data.hits?.total?.value ?? null,
  };
};

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiDetectionEfficiency = async (date_from, date_to) => {
  const raw = await getData(API.AI_SOC_DETECTION_EFFICIENCY, { date_from, date_to });
  const data = unwrapAiSocDataPayload(raw);
  if (!data) return null;
  return {
    efficiency: data.efficiency ?? null,
    incidentCount: data.incident_count ?? null,
    anomalyCount: data.anomaly_count ?? null,
  };
};

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiDetectorCoverage = async (date_from, date_to) => {
  const raw = await getData(API.AI_SOC_DETECTOR_COVERAGE, { date_from, date_to });
  const data = unwrapAiSocDataPayload(raw);
  if (!data) return null;
  return {
    activeDetectors: data.active_detectors ?? null,
    totalDetectors: data.total_detectors ?? null,
    coverage: data.coverage ?? null,
  };
};

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiDetectorPerformance = async (date_from, date_to) => {
  const raw = await getData(API.AI_SOC_DETECTOR_PERFORMANCE, { date_from, date_to });
  const data = unwrapElasticsearchAggPayload(raw);
  if (!data) return null;
  const buckets = data.aggregations?.detectors?.buckets ?? [];
  return {
    detectors: buckets.map((bucket) => ({
      key: bucket.key,
      docCount: Number(bucket.doc_count) || 0,
      avgScore: bucket.avg_score?.value ?? null,
    })),
    totalHits: data.hits?.total?.value ?? null,
  };
};

function mapAggBuckets(buckets = []) {
  return buckets.map((bucket) => {
    const occurrences = Number(bucket.occurrences ?? bucket.doc_count) || 0;
    return {
      key: bucket.key,
      docCount: occurrences,
      occurrences,
      maxRisk: bucket.max_risk?.value ?? null,
    };
  });
}

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiTopRiskEntities = async (date_from, date_to) => {
  const raw = await getData(API.AI_SOC_TOP_RISK_ENTITIES, { date_from, date_to });
  const data = unwrapElasticsearchAggPayload(raw);
  if (!data) return null;
  const entities = (data.hits?.hits || []).map((hit) => ({
    entityValue: hit._source?.entity_value ?? '',
    entityType: hit._source?.entity_type ?? '',
    riskLevel: hit._source?.risk_level ?? '',
    riskScore: hit._source?.risk_score ?? null,
  }));
  return {
    count: entities.length,
    entities,
  };
};

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiTopRiskHosts = async (date_from, date_to) => {
  const raw = await getData(API.AI_SOC_TOP_RISK_HOSTS, { date_from, date_to });
  const data = unwrapElasticsearchAggPayload(raw);
  if (!data) return null;
  const buckets = mapAggBuckets(data.aggregations?.hosts?.buckets);
  return {
    count: buckets.length,
    buckets,
  };
};

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiTopRiskUsers = async (date_from, date_to) => {
  const raw = await getData(API.AI_SOC_TOP_RISK_USERS, { date_from, date_to });
  const data = unwrapElasticsearchAggPayload(raw);
  if (!data) return null;
  const buckets = mapAggBuckets(data.aggregations?.users?.buckets);
  return {
    count: buckets.length,
    buckets,
  };
};

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiTopRiskProcesses = async (date_from, date_to) => {
  const raw = await getData(API.AI_SOC_TOP_RISK_PROCESSES, { date_from, date_to });
  const data = unwrapElasticsearchAggPayload(raw);
  if (!data) return null;
  const buckets = mapAggBuckets(data.aggregations?.processes?.buckets);
  return {
    count: buckets.length,
    buckets,
  };
};

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiRiskDistribution = async (date_from, date_to) => {
  const raw = await getData(API.AI_SOC_RISK_DISTRIBUTION, { date_from, date_to });
  const data = unwrapElasticsearchAggPayload(raw);
  if (!data) return null;
  const tiers = (data.aggregations?.risk_distribution?.buckets ?? []).map((bucket) => ({
    key: bucket.key,
    count: Number(bucket.doc_count) || 0,
  }));
  return {
    count: tiers.reduce((sum, tier) => sum + tier.count, 0),
    tiers,
  };
};

async function fetchSocAiCountMetric(apiPath, date_from, date_to) {
  const raw = await getData(apiPath, { date_from, date_to });
  const data = unwrapAiSocDataPayload(raw);
  if (!data || data.count == null) return null;
  return { count: data.count };
}

function mapSimpleAggBuckets(buckets = []) {
  return buckets.map((bucket) => {
    const occurrences = Number(bucket.occurrences ?? bucket.doc_count) || 0;
    return {
      key: bucket.key,
      docCount: occurrences,
      occurrences,
    };
  });
}

async function fetchSocAiTopAnomalyBuckets(apiPath, bucketsKey, date_from, date_to) {
  const raw = await getData(apiPath, { date_from, date_to });
  const data = unwrapElasticsearchAggPayload(raw);
  if (!data) return null;
  const buckets = mapSimpleAggBuckets(data.aggregations?.[bucketsKey]?.buckets);
  return {
    count: buckets.length,
    buckets,
  };
}

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiHostBaselines = () =>
  fetchSocAiCountMetric(API.AI_SOC_HOST_BASELINES);

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiIPBaselines = () =>
  fetchSocAiCountMetric(API.AI_SOC_IP_BASELINES);

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiProcessBaselines = () =>
  fetchSocAiCountMetric(API.AI_SOC_PROCESS_BASELINES);

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiTotalAnomaliesDetected = (date_from, date_to) =>
  fetchSocAiCountMetric(API.AI_SOC_TOTAL_ANOMALIES_DETECTED, date_from, date_to);

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiAverageAnomalyScore = async (date_from, date_to) => {
  const raw = await getData(API.AI_SOC_AVERAGE_ANOMALY_SCORE, { date_from, date_to });
  const data = unwrapElasticsearchAggPayload(raw);
  if (!data) return null;
  return {
    avgScore: data.aggregations?.avg_anomaly_score?.value ?? null,
  };
};

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiHighConfidenceAnomalies = (date_from, date_to) =>
  fetchSocAiCountMetric(API.AI_SOC_HIGH_CONFIDENCE_ANOMALIES, date_from, date_to);

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiTopAnomalousUsers = (date_from, date_to) =>
  fetchSocAiTopAnomalyBuckets(API.AI_SOC_TOP_ANOMALOUS_USERS, 'top_users', date_from, date_to);

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiTopAnomalousHosts = (date_from, date_to) =>
  fetchSocAiTopAnomalyBuckets(API.AI_SOC_TOP_ANOMALOUS_HOSTS, 'top_hosts', date_from, date_to);

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiTopAnomalousProcesses = (date_from, date_to) =>
  fetchSocAiTopAnomalyBuckets(
    API.AI_SOC_TOP_ANOMALOUS_PROCESSES,
    'top_processes',
    date_from,
    date_to,
  );

/** @param {string} date_from ISO date @param {string} date_to ISO date */
export const fetchSocAiLoginAttempts = async (date_from, date_to) => {
  const raw = await getData(API.AI_SOC_LOGIN_ATTEMPTS, { date_from, date_to });
  if (!raw || typeof raw !== 'object') return null;
  const items = Array.isArray(raw.data) ? raw.data : (Array.isArray(raw) ? raw : null);
  if (!items) return null;

  const buckets = items.map((item) => {
    const occurrences = Number(item.doc_count) || 0;
    const hours = (item.hours?.buckets || []).map((hour) => {
      const hourCount = Number(hour.doc_count) || 0;
      return {
        key: hour.key,
        docCount: hourCount,
        occurrences: hourCount,
      };
    });
    return {
      key: item.key,
      docCount: occurrences,
      occurrences,
      hours,
    };
  });

  return {
    count: buckets.length,
    buckets,
  };
};

export const fetchUebaHighRiskUsersCount = (date_from, date_to) =>
  getData(API.UEBA_HIGH_RISK_USERS_COUNT, { date_from, date_to });

export const fetchUebaAnomalyTrend = (date_from, date_to) =>
  getData(API.UEBA_ANOMALY_TREND, { date_from, date_to });

export const fetchUebaTotalAnomalies = (date_from, date_to) =>
  getData(API.UEBA_TOTAL_ANOMALIES, { date_from, date_to });

export const fetchUebaBaselineAnomalyCategoryDistribution = (date_from, date_to) =>
  getData(API.UEBA_BASELINE_ANOMALY_CATEGORY_DISTRIBUTION, { date_from, date_to });

export const IAM_DASHBOARD_REALM = 'master';
export const IAM_ADMIN_USERS_LIMIT = 500;

export const fetchIamRealmUsersCount = () => getData(API.IAM_REALM_USERS_COUNT, {});

export const fetchIamAdminUsers = (
  realm = IAM_DASHBOARD_REALM,
  limit = IAM_ADMIN_USERS_LIMIT,
) => getData(API.IAM_ADMIN_USERS, { realm, limit });

export const fetchIamFailedLoginsByPeriod = (
  realm = IAM_DASHBOARD_REALM,
  period = '24h',
) => getData(API.IAM_FAILED_LOGINS_BY_PERIOD, { realm, period });

export const fetchPamKpiGraphs = () => getData(API.PAM_KPI_GRAPHS, {});

export const fetchPamKpis = () => getData(API.PAM_KPIS, {});

export const fetchNacClusters = () => getData(API.NAC_CLUSTER, {});

/** Cluster rows with status "up" (case-insensitive). */
export function getUpClusterIps(clusters) {
  if (!Array.isArray(clusters)) return [];
  return clusters
    .filter((c) => String(c?.status ?? '').toLowerCase() === 'up')
    .map((c) => String(c?.ip ?? '').trim())
    .filter(Boolean);
}

/** Prefer selected "up" node; otherwise first up node (for node SSE). */
export function getPrimaryClusterIp(clusters) {
  if (!Array.isArray(clusters)) return null;
  const up = clusters.filter((c) => String(c?.status ?? '').toLowerCase() === 'up');
  const selected = up.find((c) => c?.selected);
  const ip = (selected ?? up[0])?.ip;
  return ip ? String(ip).trim() : null;
}

function categoryCount(categories, name) {
  if (!Array.isArray(categories)) return 0;
  const match = categories.find((row) => {
    const cat = row?.category_name;
    if (name == null) return cat == null || cat === '';
    return String(cat).toLowerCase() === String(name).toLowerCase();
  });
  return Number(match?.count) || 0;
}

/** Normalize dashboard_status SSE payload (tb-nac-ui Status.jsx). */
export function parseNacDashboardStatusPayload(parsed) {
  const payload = parsed?.data ?? parsed;
  if (!payload || typeof payload !== 'object') {
    return {
      totalNodes: 0,
      totalSwitches: 0,
      healthyNodes: 0,
      quarantinedNodes: 0,
      guestNodes: 0,
      pieSeries: [],
    };
  }

  const categories = Array.isArray(payload.categories) ? payload.categories : [];
  const pieSeries = categories
    .map((row) => {
      const name =
        row?.category_name == null || row?.category_name === ''
          ? 'Unassigned'
          : String(row.category_name);
      return { name, value: Number(row?.count) || 0 };
    })
    .filter((row) => row.value > 0);

  return {
    totalNodes: Number(payload.total_nodes) || 0,
    totalSwitches: Number(payload.total_switches) || 0,
    healthyNodes: categoryCount(categories, 'Healthy'),
    quarantinedNodes: categoryCount(categories, 'Quarantine'),
    guestNodes: categoryCount(categories, 'guest'),
    pieSeries,
  };
}

/** Cluster list for NAC default dashboard; live metrics come from dashboard_status SSE. */
export async function fetchNacDashboardData() {
  const nodeErrors = [];
  try {
    const clustersRaw = await fetchNacClusters();
    const clusters = Array.isArray(clustersRaw) ? clustersRaw : [];
    const upIps = getUpClusterIps(clusters);
    const primaryIp = getPrimaryClusterIp(clusters);
    return { clusters, upIps, primaryIp, nodeErrors };
  } catch (reason) {
    nodeErrors.push({
      ip: 'cluster',
      message:
        reason?.response?.data?.message ||
        reason?.message ||
        String(reason || 'Request failed'),
    });
    return { clusters: [], upIps: [], primaryIp: null, nodeErrors };
  }
}