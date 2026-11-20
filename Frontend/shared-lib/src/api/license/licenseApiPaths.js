import { fetchConfig } from '../../config';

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

/** Header license panel list / platform / bulk utilization URLs. */
export function getLicensePanelPaths(isAdmin, legacy) {
  if (legacy) {
    return {
      licenses: `/api/v1/license${isAdmin ? '' : '/my/licenses'}`,
      platform: '/api/v1/license/platform-license',
      utilization: '/api/v1/license/utilization',
    };
  }
  return {
    licenses: isAdmin ? '/v2/api/licenses' : '/v2/api/licenses/my',
    platform: '/v2/api/licenses/platform',
    utilization: '/v2/api/licenses/utilization',
  };
}

export function getLicenseListPath(isAdmin, legacy) {
  return getLicensePanelPaths(isAdmin, legacy).licenses;
}

export const LEGACY_UTILIZATION_REST_PATH = '/api/v1/license/utilization';
export const V2_UTILIZATION_REST_PATH = '/v2/api/licenses/utilization';