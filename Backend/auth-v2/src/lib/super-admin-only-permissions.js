import { ValidationError } from './app-error.js';
import {
  CYBERSIO_PRODUCT_CODE,
  CYBERSIO_SUPER_ADMIN_ONLY_PERMISSION_KEYS,
  CYBERSIO_SUPER_ADMIN_ONLY_RESOURCES,
} from '../config/constants.js';

export function superAdminOnlyPermissionLikePatterns() {
  return [
    ...CYBERSIO_SUPER_ADMIN_ONLY_RESOURCES.map(
      (resource) => `${CYBERSIO_PRODUCT_CODE}.${resource}.%`
    ),
    ...CYBERSIO_SUPER_ADMIN_ONLY_PERMISSION_KEYS,
  ];
}

export function isSuperAdminOnlyPermissionKey(permissionKey) {
  const key = String(permissionKey ?? '').toLowerCase();
  if (
    CYBERSIO_SUPER_ADMIN_ONLY_PERMISSION_KEYS.some(
      (catalogKey) => key === String(catalogKey).toLowerCase()
    )
  ) {
    return true;
  }
  return CYBERSIO_SUPER_ADMIN_ONLY_RESOURCES.some((resource) =>
    key.startsWith(`${CYBERSIO_PRODUCT_CODE}.${resource}.`)
  );
}

/** Omit from GET /permissions catalog for every caller, including platform SUPER_ADMIN. */
export function isCatalogHiddenPermissionKey(permissionKey) {
  return isSuperAdminOnlyPermissionKey(permissionKey);
}

/** Reject tenant.* on any role other than SUPER_ADMIN (custom / TENANT_ADMIN picks). */
export function assertNonSuperAdminRolePermissionKeys(permissionKeys, roleName) {
  if (String(roleName ?? '').trim() === 'SUPER_ADMIN') return;
  if (!permissionKeys?.length) return;
  if (permissionKeys.some(isSuperAdminOnlyPermissionKey)) {
    throw new ValidationError(
      'Tenant-level permissions are reserved for the SUPER_ADMIN role'
    );
  }
}
