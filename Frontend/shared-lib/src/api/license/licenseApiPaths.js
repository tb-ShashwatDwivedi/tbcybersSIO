import { fetchConfig } from '../../config';

/** GET only — global product catalog (auth-v2 `listLicenseProducts`, no tenant scope). */
const V2_LICENSE_CATALOG_GET = '/v2/api/licenses/products';

function appendTenantIdQuery(url, tenantId) {
  if (!tenantId || !url) return url;
  if (/[?&]tenantId=/.test(url)) return url;
  const separator = url.includes('?') ? '&' : '?';
  return `${url}${separator}tenantId=${encodeURIComponent(String(tenantId))}`;
}

/** Session / me payload → tenant for auth-v2 `resolveScopedTenantId` (query `tenantId`). */
export function resolveLicenseTenantId(user, userInfo) {
  const u = user || userInfo;
  if (!u) return null;
  return u.tenant_id ?? u.tenantId ?? u.tenant?.id ?? null;
}

/** Platform-admin tenant switch (rbac) or session tenant — for scoped license GETs including `/my`. */
export function resolveLicenseRequestTenantId(user, userInfo) {
  try {
    const stored = localStorage.getItem('rbac_selected_tenant_id');
    if (stored) return stored;
  } catch (_) {
    /* ignore */
  }
  return resolveLicenseTenantId(user, userInfo);
}

/**
 * auth-v2: attach `tenantId` for tenant-scoped license routes (platform, issued list, CRUD).
 * Skip for GET `/v2/api/licenses/products` (catalog). POST to same path still needs tenant.
 */
export function withLicenseTenantQuery(path, tenantId, { method = 'GET' } = {}) {
  if (!path || !tenantId) return path;
  const normalized = String(method).toUpperCase();
  if (
    normalized === 'GET'
    && (path === V2_LICENSE_CATALOG_GET || path.endsWith(V2_LICENSE_CATALOG_GET))
  ) {
    return path;
  }
  if (!path.includes('/v2/api/licenses')) return path;
  return appendTenantIdQuery(path, tenantId);
}

export function licenseTenantQueryParams(tenantId) {
  return tenantId ? { tenantId: String(tenantId) } : {};
}

/** Unwrap auth-v2 `{ success, data }` or pass through legacy bodies. */
export function unwrapLicenseEnvelope(payload) {
  if (payload?.success === true && payload.data !== undefined) return payload.data;
  return payload;
}

const LEGACY_ADMIN = {
  LICENSE_PRODUCTS: '/api/v1/license/products',
  CREATE_PLATFORM_LICENSE: '/api/v1/license/platform-license',
  CREATE_PRODUCT_LICENSES: '/api/v1/license/product-licenses',
  GET_PLATFORM_LICENSE: '/api/v1/license/platform-license',
  GET_MY_LICENSES: '/api/v1/license/my/licenses',
  GET_ALL_LICENSES: '/api/v1/license/',
  GET_LICENSE_UTILIZATION: '/api/v1/license/utilization',
  GET_LICENSE_AUDIT: '/api/v1/license/audit',
  GET_PRODUCT_LICENSE: (licenseId) => `/api/v1/license/${licenseId}`,
  UPDATE_PRODUCT_LICENSES: (licenseId) => `/api/v1/license/${licenseId}/renew`,
  ACTIVATE_PRODUCT_LICENSE: (licenseId) => `/api/v1/license/${licenseId}/activate`,
  DEACTIVATE_PRODUCT_LICENSE: (licenseId) => `/api/v1/license/${licenseId}/deactivate`,
};

const V2_ADMIN = {
  LICENSE_PRODUCTS: '/v2/api/licenses/products',
  CREATE_PLATFORM_LICENSE: '/v2/api/licenses/platform',
  CREATE_PRODUCT_LICENSES: '/v2/api/licenses/products',
  GET_PLATFORM_LICENSE: '/v2/api/licenses/platform',
  GET_MY_LICENSES: '/v2/api/licenses/my',
  GET_ALL_LICENSES: '/v2/api/licenses',
  GET_LICENSE_UTILIZATION: '/v2/api/licenses/utilization',
  GET_LICENSE_AUDIT: '/v2/api/licenses/audit',
  GET_PRODUCT_LICENSE: (licenseId) => `/v2/api/licenses/${licenseId}`,
  UPDATE_PRODUCT_LICENSES: (licenseId) => `/v2/api/licenses/${licenseId}/renew`,
  ACTIVATE_PRODUCT_LICENSE: (licenseId) => `/v2/api/licenses/${licenseId}/activate`,
  DEACTIVATE_PRODUCT_LICENSE: (licenseId) => `/v2/api/licenses/${licenseId}/deactivate`,
};

export async function useLegacyLicenseApi() {
  try {
    const cfg = await fetchConfig();
    return cfg?.USE_LEGACY_RBAC === true;
  } catch (_) {
    return false;
  }
}

/** Platform admin / cybersio Administration license endpoints. */
export async function getLicenseAdminApi() {
  const legacy = await useLegacyLicenseApi();
  return legacy ? { ...LEGACY_ADMIN } : { ...V2_ADMIN };
}

/** Header license panel list / platform / bulk utilization URLs (v2 list + `/my` are tenant-scoped). */
export function getLicensePanelPaths(isAdmin, legacy, tenantId) {
  if (legacy) {
    return {
      licenses: `/api/v1/license${isAdmin ? '' : '/my/licenses'}`,
      platform: '/api/v1/license/platform-license',
      utilization: '/api/v1/license/utilization',
    };
  }
  const paths = {
    licenses: isAdmin ? '/v2/api/licenses' : '/v2/api/licenses/my',
    platform: '/v2/api/licenses/platform',
    utilization: '/v2/api/licenses/utilization',
  };
  if (!tenantId) return paths;
  return {
    licenses: withLicenseTenantQuery(paths.licenses, tenantId, { method: 'GET' }),
    platform: withLicenseTenantQuery(paths.platform, tenantId, { method: 'GET' }),
    utilization: withLicenseTenantQuery(paths.utilization, tenantId, { method: 'GET' }),
  };
}

export function getLicenseListPath(isAdmin, legacy, tenantId) {
  return getLicensePanelPaths(isAdmin, legacy, tenantId).licenses;
}

export const LEGACY_UTILIZATION_REST_PATH = '/api/v1/license/utilization';
export const V2_UTILIZATION_REST_PATH = '/v2/api/licenses/utilization';