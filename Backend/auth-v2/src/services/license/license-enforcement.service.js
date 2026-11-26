import { query } from '../../database/pool.js';
import { env } from '../../config/env.js';
import { ConflictError, ForbiddenError } from '../../lib/app-error.js';
import * as licenseRepo from '../../repositories/license.repository.js';
import { userHasSuperAdminRole } from '../permission.service.js';
import { graceEndDate, isWithinLicenseWindow } from '../../lib/license-dates.js';

const SCHEMA = env.pgSchema;
const ADMIN_ROLE_NAMES = new Set(['SUPER_ADMIN', 'TENANT_ADMIN']);

function assertPlatformRowValid(license) {
  if (!license) {
    throw new ForbiddenError('No active platform license found');
  }
  if (!['active', 'validated'].includes(license.status)) {
    throw new ForbiddenError('Platform license is not active');
  }
  if (!isWithinLicenseWindow(license)) {
    throw new ForbiddenError('Platform license has expired');
  }
}

export async function assertTenantPlatformLicenseForLogin(tenantId, userId) {
  if (await userHasSuperAdminRole(userId, tenantId)) {
    return null;
  }
  const license = await licenseRepo.getActivePlatformLicense(tenantId);
  assertPlatformRowValid(license);
  return license;
}

export async function rolesConsumeAdminBucket(tenantId, roleIds, client = null) {
  if (!roleIds?.length) return false;
  const runner = client ? client.query.bind(client) : query;
  const res = await runner(
    `SELECT r.name,
            bool_or(lower(coalesce(p.license_bucket, '')) = 'admin') AS has_admin_perm
     FROM ${SCHEMA}.roles r
     LEFT JOIN ${SCHEMA}.role_permissions rp ON rp.role_id = r.id
     LEFT JOIN ${SCHEMA}.permissions p ON p.id = rp.permission_id
     WHERE r.tenant_id = $1 AND r.id = ANY($2::uuid[]) AND r.deleted_at IS NULL
     GROUP BY r.id, r.name`,
    [tenantId, roleIds]
  );
  for (const row of res.rows) {
    if (ADMIN_ROLE_NAMES.has(row.name) || row.has_admin_perm) {
      return true;
    }
  }
  return false;
}

export async function assertSeatAvailableForNewAssignment(tenantId, roleIds, client) {
  const license = await licenseRepo.lockActivePlatformLicense(tenantId, client);
  assertPlatformRowValid(license);
  const isAdmin = await rolesConsumeAdminBucket(tenantId, roleIds, client);
  if (isAdmin) {
    if (license.current_admins >= license.max_admins) {
      throw new ConflictError('Admin license limit exceeded');
    }
    await licenseRepo.incrementPlatformUsage(tenantId, license.id, { adminDelta: 1, userDelta: 0 }, client);
  } else {
    if (license.current_users >= license.max_users) {
      throw new ConflictError('User license limit exceeded');
    }
    await licenseRepo.incrementPlatformUsage(tenantId, license.id, { adminDelta: 0, userDelta: 1 }, client);
  }
  return { license, isAdmin };
}

export async function adjustSeatsAfterRoleChange(tenantId, userId, previousRoleIds, nextRoleIds, client) {
  const wasAdmin = await rolesConsumeAdminBucket(tenantId, previousRoleIds, client);
  const willBeAdmin = await rolesConsumeAdminBucket(tenantId, nextRoleIds, client);
  if (wasAdmin === willBeAdmin) return;

  const license = await licenseRepo.lockActivePlatformLicense(tenantId, client);
  assertPlatformRowValid(license);

  if (!wasAdmin && willBeAdmin) {
    if (license.current_admins >= license.max_admins) {
      throw new ConflictError('Admin license limit exceeded');
    }
    await licenseRepo.incrementPlatformUsage(tenantId, license.id, { adminDelta: 1, userDelta: -1 }, client);
  } else if (wasAdmin && !willBeAdmin) {
    if (license.current_users >= license.max_users) {
      throw new ConflictError('User license limit exceeded');
    }
    await licenseRepo.incrementPlatformUsage(tenantId, license.id, { adminDelta: -1, userDelta: 1 }, client);
  }
}

/** Gateway product proxies call this with the session tenant. No cross-tenant override. */
export async function checkProductAccess(tenantId, legacyProductId) {
  const platform = await licenseRepo.getActivePlatformLicense(tenantId);
  assertPlatformRowValid(platform);

  const license = await licenseRepo.getActiveProductLicenseByLegacyId(tenantId, legacyProductId);
  if (!license || !isWithinLicenseWindow(license)) {
    throw new ForbiddenError('No active license for this product');
  }
  const now = new Date();
  if (new Date(license.end_date) < now && license.enforcement_mode === 'hard') {
    throw new ForbiddenError('License expired');
  }

  return {
    allowed: true,
    license: {
      license_id: license.id,
      product_id: license.legacy_product_id,
      license_key: license.license_key,
      status: license.status,
      start_date: license.start_date,
      end_date: license.end_date,
      grace_end_date: graceEndDate(license),
      enforcement_mode: license.enforcement_mode,
      eps_value: license.eps_value,
      storage_value: license.storage_value,
      max_assets: license.max_assets,
      metadata: license.metadata,
    },
  };
}

/** Free the seat taken when the user's roles were assigned. No-op if the tenant has no platform license. */
export async function releaseSeatOnUserDelete(tenantId, roleIds, client) {
  if (!roleIds?.length) return;
  const license = await licenseRepo.lockActivePlatformLicense(tenantId, client);
  if (!license) return;
  const isAdmin = await rolesConsumeAdminBucket(tenantId, roleIds, client);
  await licenseRepo.incrementPlatformUsage(
    tenantId,
    license.id,
    isAdmin ? { adminDelta: -1, userDelta: 0 } : { adminDelta: 0, userDelta: -1 },
    client
  );
}

export async function getUserRoleIds(tenantId, userId, client = null) {
  const runner = client ? client.query.bind(client) : query;
  const res = await runner(
    `SELECT ur.role_id
     FROM ${SCHEMA}.user_roles ur
     INNER JOIN ${SCHEMA}.roles r ON r.id = ur.role_id AND r.tenant_id = $1 AND r.deleted_at IS NULL
     WHERE ur.user_id = $2`,
    [tenantId, userId]
  );
  return res.rows.map((r) => r.role_id);
}
