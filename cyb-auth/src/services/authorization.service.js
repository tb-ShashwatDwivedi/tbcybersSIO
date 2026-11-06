const { query } = require('../database/query');
const Q = require('../queries/authorization');
const userRoleRepository = require('../repositories/userRole.repository');

function buildPermissionKey(product, resource, action) {
  return `${product}.${resource}.${action}`;
}

async function hasPermission(userId, tenantId, permissionKey) {
  const { rows } = await query(Q.USER_HAS_PERMISSION, [
    userId,
    tenantId,
    permissionKey,
  ]);
  return rows.length > 0;
}

async function evaluate(userId, tenantId, { product, resource, action }) {
  const permissionKey = buildPermissionKey(product, resource, action);
  const allowed = await hasPermission(userId, tenantId, permissionKey);
  return {
    decision: allowed ? 'ALLOW' : 'DENY',
    permissionKey,
  };
}

async function listEffectivePermissions(userId, tenantId) {
  const { rows } = await query(Q.LIST_USER_PERMISSION_KEYS, [userId, tenantId]);
  return rows.map((r) => r.permission_key);
}

async function listEffectiveRoles(userId) {
  return userRoleRepository.listForUser(userId);
}

module.exports = {
  buildPermissionKey,
  hasPermission,
  evaluate,
  listEffectivePermissions,
  listEffectiveRoles,
};
