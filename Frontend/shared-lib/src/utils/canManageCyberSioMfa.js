/**
 * Whether the current user can enable/disable/reset CyberSIO MFA for others.
 * Mirrors Backend/dist-api-gateway/src/modules/mfa/mfa.adminAccess.js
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

export const canManageCyberSioMfa = ({ roles = [], catalogPermissions = [] } = {}) => {
  const roleKeys = (Array.isArray(roles) ? roles : []).map(normalizeKey).filter(Boolean);
  const permKeys = (Array.isArray(catalogPermissions) ? catalogPermissions : [])
    .map((p) => normalizeKey(typeof p === 'string' ? p : p?.permission_name))
    .filter(Boolean);

  if (roleKeys.some((r) => MFA_ADMIN_ROLE_KEYS.has(r))) {
    return true;
  }
  return permKeys.some((p) => MFA_ADMIN_PERMISSION_KEYS.has(p));
};
