import { env } from './env.js';

export const SCHEMA = env.pgSchema;

/** Product code for IAM / user-role-management APIs (matches rbac_permissions CyberSIO section). */
export const CYBERSIO_PRODUCT_CODE = 'cybersio';

/** Platform-only IAM resources; only SUPER_ADMIN roles may hold cybersio.<resource>.* */
export const CYBERSIO_SUPER_ADMIN_ONLY_RESOURCES = ['tenant'];

/** Catalog + role-picker omit; only SUPER_ADMIN may hold these keys (permission.read stays visible). */
export const CYBERSIO_SUPER_ADMIN_ONLY_PERMISSION_KEYS = [
  `${CYBERSIO_PRODUCT_CODE}.permission.create`,
  `${CYBERSIO_PRODUCT_CODE}.permission.delete`,
];

/** IAM console resources a tenant admin may use (excludes platform-only tenant.*). */
export const CYBERSIO_ADMIN_RESOURCES = [
  'dashboard',
  'user',
  'role',
  'permission',
  'group',
  'profile',
  'scope',
  'policy',
  'audit_log',
  'authorization',
  'ldap',
];
