/**
 * CyberSIO MFA admin authorization (roles + RBAC catalog permissions).
 * Keep in sync with frontend canManageCyberSioMfa().
 */
const MFA_ADMIN_ROLE_KEYS = new Set([
  'super_admin',
  'admin',
  'cybersio-admin',
  'tbiam-admin',
  'tbsiemadmin',
  'cyb.admin',
  'cyb.super_admin',
  'cyb-admin',
  'cyb_admin',
]);

const MFA_ADMIN_PERMISSION_KEYS = new Set([
  'super_admin',
  'cyb.admin',
  'cyb.super_admin',
  'tbiam.admin',
]);

const normalizeKey = (value) => String(value || '').trim().toLowerCase();

const isMfaAdminUser = ({ roles = [], permissions = [] } = {}) => {
  const roleKeys = (Array.isArray(roles) ? roles : []).map(normalizeKey).filter(Boolean);
  const permKeys = (Array.isArray(permissions) ? permissions : [])
    .map((p) => normalizeKey(typeof p === 'string' ? p : p?.permission_name))
    .filter(Boolean);

  if (roleKeys.some((r) => MFA_ADMIN_ROLE_KEYS.has(r))) {
    return true;
  }
  return permKeys.some((p) => MFA_ADMIN_PERMISSION_KEYS.has(p));
};

module.exports = {
  MFA_ADMIN_ROLE_KEYS,
  MFA_ADMIN_PERMISSION_KEYS,
  isMfaAdminUser,
};
