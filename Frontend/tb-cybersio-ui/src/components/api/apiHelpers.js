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


export const fetchPatchDeployKpi = async (queryParams = {}) => {
  const params =
    queryParams && typeof queryParams === 'object' && !Array.isArray(queryParams)
      ? queryParams
      : {};
  const response = await getData(API.DEPLOY_KPI, params);
  return response;
};



export const fetchPatchDeployChart = async (date_from, date_to, chart = 'failed_deploy') => {
  const path = API.DEPLOY_CHART(date_from, date_to, chart);
  const response = await getData(path, {});
  return response;
};

/** @param {string} startDate YYYY-MM-DD
 *  @param {string} endDate YYYY-MM-DD */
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