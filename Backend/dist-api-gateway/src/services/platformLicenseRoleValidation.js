const axios = require('axios');
const logger = require('../utils/logger');
const { parseServiceBaseUrl } = require('../utils/serviceEnvUrl');
const { getHealthyServiceTarget } = require('../utils/healthyServiceTarget');
const { getServiceUrl, isServiceHealthy } = require('./ServiceDiscovery');

const ADMIN_LICENSE_CACHE_TTL_MS = 5 * 60 * 1000;

let adminLicensePermissionNamesCache = null;
let adminLicensePermissionNamesCacheExpiresAt = 0;

const isNumericRoleId = (value) => /^\d+$/.test(String(value).trim());

const isLegacyAdminRoleName = (role) => {
  const normalized = String(role).toLowerCase();
  return normalized === 'admin' || normalized === 'super_admin';
};

const isSuperAdminRoleName = (role) => String(role).toLowerCase() === 'super_admin';

const resolveRbacServiceBaseUrl = async () => {
  const target = await getHealthyServiceTarget({
    serviceName: 'RBAC',
    envVarName: 'RBAC_SERVICE_URL',
    fallbackTarget: 'https://localhost:5003',
    healthPath: '/health',
    targetSuffixToStrip: '/api/v1/rbac'
  });

  if (target) {
    return target;
  }

  try {
    if (await isServiceHealthy('rbac')) {
      return getServiceUrl('rbac');
    }
  } catch (error) {
    logger.warn('RBAC service discovery failed for license role validation', {
      error: error.message
    });
  }

  return parseServiceBaseUrl(process.env.RBAC_SERVICE_URL, 'https://localhost:5003');
};

const getHttpsAgent = () =>
  new (require('https').Agent)({
    rejectUnauthorized: false
  });

const fetchRbacCatalogRolePermissions = async (roleId) => {
  const base = await resolveRbacServiceBaseUrl();
  const id = encodeURIComponent(String(roleId).trim());
  const url = `${base}/api/v1/rbac/catalog/roles/${id}/permissions`;

  const response = await axios.get(url, {
    timeout: 20000,
    headers: { Accept: 'application/json' },
    httpsAgent: getHttpsAgent()
  });

  const payload = response.data?.data || response.data;
  return {
    role: payload?.role || null,
    permissions: Array.isArray(payload?.permissions) ? payload.permissions : []
  };
};

/**
 * Load permission names tagged as admin license bucket from RBAC catalog.
 * Used as a secondary signal when license_bucket is present on permission rows.
 */
const fetchAdminLicensePermissionNames = async () => {
  const now = Date.now();
  if (adminLicensePermissionNamesCache && now < adminLicensePermissionNamesCacheExpiresAt) {
    return adminLicensePermissionNamesCache;
  }

  const base = await resolveRbacServiceBaseUrl();
  const url = `${base}/api/v1/rbac/catalog/permissions?license_bucket=admin&limit=500`;

  try {
    const response = await axios.get(url, {
      timeout: 20000,
      headers: { Accept: 'application/json' },
      httpsAgent: getHttpsAgent()
    });

    const payload = response.data?.data || response.data;
    const permissions = Array.isArray(payload?.permissions) ? payload.permissions : [];
    const names = new Set(
      permissions
        .filter((permission) => String(permission?.license_bucket || '').toLowerCase() === 'admin')
        .map((permission) => permission?.permission_name)
        .filter((name) => typeof name === 'string' && name.trim())
    );

    adminLicensePermissionNamesCache = names;
    adminLicensePermissionNamesCacheExpiresAt = now + ADMIN_LICENSE_CACHE_TTL_MS;

    logger.debug('Loaded admin license permissions from RBAC catalog', {
      count: names.size,
      permissionNames: [...names]
    });

    return names;
  } catch (error) {
    logger.error('Failed to load admin license permissions from RBAC catalog', {
      error: error.message
    });
    const err = new Error('Unable to resolve admin license permissions from RBAC');
    err.status = 503;
    err.code = 'ADMIN_LICENSE_PERMISSIONS_LOOKUP_FAILED';
    throw err;
  }
};

/**
 * True when a permission should consume platform_license.current_admins.
 */
const isAdminLicensePermission = (permission, adminLicensePermissionNames = new Set()) => {
  if (!permission) return false;

  const bucket = String(permission.license_bucket || '').toLowerCase();
  if (bucket === 'admin') return true;
  if (bucket === 'user') return false;

  const name = String(permission.permission_name || '').toLowerCase();
  if (!name) return false;

  if (adminLicensePermissionNames.has(permission.permission_name)) {
    return true;
  }

  return name === 'super_admin' || name === 'admin' || name.endsWith('.admin');
};

/**
 * Classify resolved RBAC permissions into admin vs user license bucket.
 * Any admin permission -> current_admins; otherwise -> current_users.
 */
const classifyPermissions = async (permissions = [], catalogRoleNames = []) => {
  let adminLicensePermissionNames = new Set();
  try {
    adminLicensePermissionNames = await fetchAdminLicensePermissionNames();
  } catch (error) {
    logger.warn('Admin license permission catalog unavailable; using permission-name heuristics', {
      error: error.message
    });
  }

  const hasAdminPermission = permissions.some((permission) =>
    isAdminLicensePermission(permission, adminLicensePermissionNames)
  );

  if (hasAdminPermission) {
    return { isAdmin: true, permissions };
  }

  if (permissions.length > 0) {
    return { isAdmin: false, permissions };
  }

  const isAdmin = catalogRoleNames.some(isLegacyAdminRoleName);
  return { isAdmin, permissions };
};

/**
 * Resolve admin vs normal user license bucket from RBAC role IDs.
 * Falls back to legacy role-name matching when non-numeric role values are provided.
 */
async function getUserTypeFromRoles(roleIds = []) {
  const roles = Array.isArray(roleIds) ? roleIds : [];
  const numericRoleIds = roles.filter(isNumericRoleId);

  if (numericRoleIds.length === 0) {
    const isAdmin = roles.some(isLegacyAdminRoleName);
    return { isAdmin, permissions: [] };
  }

  const permissions = [];
  const catalogRoleNames = [];
  const seenPermissionNames = new Set();

  for (const roleId of numericRoleIds) {
    try {
      const { role, permissions: rolePermissions } = await fetchRbacCatalogRolePermissions(roleId);
      const roleName = role?.role_name || role?.name;
      if (roleName) {
        catalogRoleNames.push(roleName);
      }

      for (const permission of rolePermissions) {
        const permissionName = permission?.permission_name;
        if (!permissionName || seenPermissionNames.has(permissionName)) {
          continue;
        }
        seenPermissionNames.add(permissionName);
        permissions.push(permission);
      }
    } catch (error) {
      logger.error('Failed to fetch RBAC catalog permissions for role', {
        roleId,
        error: error.message
      });
      const err = new Error(`Unable to resolve permissions for role ${roleId}`);
      err.status = 400;
      err.code = 'ROLE_PERMISSIONS_LOOKUP_FAILED';
      throw err;
    }
  }

  const result = await classifyPermissions(permissions, catalogRoleNames);

  logger.debug('Resolved platform license bucket from roles', {
    roles,
    isAdmin: result.isAdmin,
    permissionNames: permissions.map((permission) => permission.permission_name),
    catalogRoleNames
  });

  return result;
}

/**
 * True when roles resolve to CyberSIO super_admin (catalog permission or role name).
 */
async function isSuperAdminFromRoles(roleIds = []) {
  const roles = Array.isArray(roleIds) ? roleIds : [];
  if (roles.some(isSuperAdminRoleName)) {
    return true;
  }

  const numericRoleIds = roles.filter(isNumericRoleId);
  if (numericRoleIds.length === 0) {
    return false;
  }

  for (const roleId of numericRoleIds) {
    try {
      const { role, permissions: rolePermissions } = await fetchRbacCatalogRolePermissions(roleId);
      const roleName = role?.role_name || role?.name;
      if (roleName && isSuperAdminRoleName(roleName)) {
        return true;
      }
      if (
        rolePermissions.some(
          (permission) =>
            String(permission?.permission_name || '').toLowerCase() === 'super_admin'
        )
      ) {
        return true;
      }
    } catch (error) {
      logger.error('Failed to resolve super_admin for role', {
        roleId,
        error: error.message,
      });
      const err = new Error(`Unable to resolve permissions for role ${roleId}`);
      err.status = 400;
      err.code = 'ROLE_PERMISSIONS_LOOKUP_FAILED';
      throw err;
    }
  }

  return false;
}

module.exports = {
  getUserTypeFromRoles,
  isSuperAdminFromRoles,
  fetchRbacCatalogRolePermissions,
  fetchAdminLicensePermissionNames,
  classifyPermissions,
  isAdminLicensePermission,
  isSuperAdminRoleName,
};
