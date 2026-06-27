export const API = {
    SIEM_SECURITY_EVENTS: "/tbsiem/threatDetection/threatHuntingDashboard",
    ALL_COMPLIANCE_SCORES: "/tbueba/allComplianceScores",
    UEBA_HIGH_RISK_USERS_COUNT: '/tbueba/highRiskUsersCount',
    UEBA_ANOMALY_TREND: '/tbueba/anomalyTrend',
    UEBA_TOTAL_ANOMALIES: '/tbueba/totalAnomalies',
    UEBA_BASELINE_ANOMALY_CATEGORY_DISTRIBUTION: '/tbueba/baselineAnomalyCategoryDistribution',
    SIEM_VULNERABILITY: "/tbsiem/threatDetection/vulnerabilityDetectionDashboard",
    SIEM_MITRE_ATTACK: "/tbsiem/threatDetection/mitreDashboard",
    GET_VA_DASHBOARD_STATS: '/api/v1/scannerdashboardsummary',
    VA_DASHBOARD_TOTAL_SCANS: '/api/v1/scannertimeline',
    VA_CWE: "/api/v1/webscannercommonweakness",
    VA_CVE: "/api/v1/topcriticalcvesandcpes",
    NAC_CHART_DATA: '/v1/tbnac/chart_data',
    NAC_AUDIT_LOGS: (time) => `/v1/tbnac/audit_logs_count?hours=${time}`,
    NAC_CLUSTER: '/v1/tbnac/cluster',
    NAC_CONNECTED_DEVICES: '/v1/tbnac/connected_devices',
    NAC_DASHBOARD_STATUS: '/v1/tbnac/dashboard_status',
    SYSLOG_GET_MESSAGE_COUNT: '/syslog/getMessageCount',
    SYSLOG_GET_SEVERITY_COUNT: '/syslog/severityCount',
    SYSLOG_GET_DASHBOARD_SUMMARY: '/syslog/dashboard/summary',
    VERSION: '/cybersio/version',
    AUDIT_LOGS: '/api/auditLogs',
    ASSETS: '/api/assets/getAssets',
    CREATE_ASSETS: '/api/assets/create',
    UPDATE_ASSET: (assetId) =>
        `/api/assets/updateAsset/${encodeURIComponent(String(assetId))}`,
    IMPORT_ASSETS: '/api/assets/importAssets',
    DELETE_ASSETS: '/api/assets/deleteAsset',
    BULK_IMPORT_ASSETS: '/api/assets/bulkImport',
    LICENSE_PRODUCTS: '/api/v1/license/products',
    CREATE_PLATFORM_LICENSE: '/api/v1/license/platform-license',
    CREATE_PRODUCT_LICENSES: '/api/v1/license/product-licenses',
    GET_PLATFORM_LICENSE: '/api/v1/license/platform-license',
    // GET_MY_LICENSES: '/api/v1/license/my/licenses',
    GET_MY_LICENSES: '/api/v1/license/',
    GET_ALL_LICENSES: '/api/v1/license/',
    GET_LICENSE_UTILIZATION: '/api/v1/license/utilization',
    GET_LICENSE_AUDIT: '/api/v1/license/audit',
    GET_PRODUCT_LICENSE: (licenseId) => `/api/v1/license/${licenseId}`,
    UPDATE_PRODUCT_LICENSES: (licenseId) => `/api/v1/license/${licenseId}/renew`,
    ACTIVATE_PRODUCT_LICENSE: (licenseId) => `/api/v1/license/${licenseId}/activate`,
    DEACTIVATE_PRODUCT_LICENSE: (licenseId) => `/api/v1/license/${licenseId}/deactivate`,

    // siem dashboard api
    THREAT_HUNTING_DASHBOARD: "/tbsiem/threatDetection/threatHuntingDashboard",
    SIEM_AGENTS_SUMMARY_STATUS: '/tbsiem/homeDashboard/agents/summary/status',
    SIEM_TOP_MITRE_AND_AGENTS: (interval) =>
        `/tbsiem/homeDashboard/top_10_mitreandagents/${encodeURIComponent(interval)}`,
    SIEM_FIM_EVENTS: (interval) =>
        `/tbsiem/homeDashboard/fim_events/${encodeURIComponent(interval)}`,
    //patch manager dashboard api
    DEPLOY_KPI: "/v1/tbpatch/deploy/kpi",
    DEPLOY_CHART: (date_from, date_to, chart) =>
        `/v1/tbpatch/deploy/chart?date_from=${encodeURIComponent(date_from)}&date_to=${encodeURIComponent(date_to)}&chart=${encodeURIComponent(chart)}`,

    // SOAR default dashboard (CyberSio)
    SOAR_DASHBOARD_MTTR: '/tbsoar/v1/dashboard/mttr',
    SOAR_DASHBOARD_PLAYBOOK_OVERVIEW: '/tbsoar/v1/dashboard/playbookExecutionOverview',
    SOAR_DASHBOARD_RESOLUTION_RATE: '/tbsoar/v1/dashboard/resolutionRate',
    SOAR_DASHBOARD_EXECUTION_MODE_OVERVIEW: '/tbsoar/v1/dashboard/executionModeOverview',
    SOAR_DASHBOARD_INCIDENTS_PER_DAY: '/tbsoar/v1/dashboard/incidentsPerDay',
    SOAR_DASHBOARD_CASE_OVERVIEW: '/tbsoar/v1/dashboard/caseOverview',
    SOAR_DASHBOARD_INCIDENT_SEVERITY_COUNT: '/tbsoar/v1/dashboard/incidentSeverityCount',

    // IAM default dashboard
    IAM_REALM_USERS_COUNT: '/v1/tbiam/realm-users/count',
    IAM_ADMIN_USERS: '/v1/tbiam/dashboard/admin-users',
    IAM_FAILED_LOGINS_BY_PERIOD: '/v1/tbiam/dashboard/failed-logins-by-period',

    // PAM default dashboard
    PAM_KPI_GRAPHS: '/v1/tbpam/pam-kpi-graphs',
    PAM_KPIS: '/v1/tbpam/pam-kpis',

}