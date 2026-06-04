const axios = require('axios');
const logger = require('../utils/logger');

const ADMIN_LICENSE_CACHE_TTL_MS = 5 * 60 * 1000;

let adminLicensePermissionNamesCache = null;
let adminLicensePermissionNamesCacheExpiresAt = 0;

const isNumericRoleId = (value) => /^\d+$/.test(String(value).trim());

const resolveRbacGatewayBaseUrl = () => {
  const port = process.env.PORT || 5002;
  return `https://localhost:${port}`;
};

const getHttpsAgent = () =>
  new (require('https').Agent)({
    rejectUnauthorized: false
  });

const fetchRbacCatalogRolePermissions = async (roleId) => {
  const base = resolveRbacGatewayBaseUrl();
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
 * Load permission names that count toward platform_license.current_admins from RBAC catalog.
 * Configure via permissions.license_bucket = 'admin' in tb-rbac.
 */
const fetchAdminLicensePermissionNames = async () => {
  const now = Date.now();
  if (adminLicensePermissionNamesCache && now < adminLicensePermissionNamesCacheExpiresAt) {
    return adminLicensePermissionNamesCache;
  }

  const base = resolveRbacGatewayBaseUrl();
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

const classifyPermissions = async (permissions = []) => {
  const adminLicensePermissionNames = await fetchAdminLicensePermissionNames();

  return {
    isAdmin: permissions.some((permission) =>
      adminLicensePermissionNames.has(permission?.permission_name)
    ),
    permissions
  };
};

/**
 * Resolve admin vs normal user license bucket from RBAC role IDs.
 * Falls back to legacy role-name matching when non-numeric role values are provided.
 */
async function getUserTypeFromRoles(roleIds = []) {
  const roles = Array.isArray(roleIds) ? roleIds : [];
  const numericRoleIds = roles.filter(isNumericRoleId);

  if (numericRoleIds.length === 0) {
    const isAdmin = roles.some((role) => String(role).toLowerCase() === 'admin');
    return { isAdmin, permissions: [] };
  }

  const permissions = [];
  const seenPermissionNames = new Set();

  for (const roleId of numericRoleIds) {
    try {
      const { permissions: rolePermissions } = await fetchRbacCatalogRolePermissions(roleId);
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

  return classifyPermissions(permissions);
}

module.exports = {
  getUserTypeFromRoles,
  fetchRbacCatalogRolePermissions,
  fetchAdminLicensePermissionNames,
  classifyPermissions
};
