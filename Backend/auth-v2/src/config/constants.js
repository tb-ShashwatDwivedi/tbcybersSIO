import { env } from './env.js';

export const SCHEMA = env.pgSchema;

/** Product code for IAM / user-role-management APIs (matches rbac_permissions CyberSIO section). */
export const CYBERSIO_PRODUCT_CODE = 'cybersio';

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
