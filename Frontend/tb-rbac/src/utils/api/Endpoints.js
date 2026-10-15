export const Endpoints = {
    DASHBOARD_KPIS: "/v2/api/dashboard/kpis",
    AUDIT_LOGS: "/v2/api/audit-logs",
    TENANTS: "/v2/api/tenants",
    tenantById: (id) => `/v2/api/tenants/${id}`,
    USERS: "/v2/api/users",
    CREATE_USER: "/v2/api/users",
    userById: (id) => `/v2/api/users/${id}`,
    ROLES: "/v2/api/roles",
    roleById: (id) => `/v2/api/roles/${id}`,
    GROUPS: "/v2/api/groups",
    PERMISSIONS: "/v2/api/permissions",
};