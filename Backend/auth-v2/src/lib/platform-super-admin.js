import { query } from '../database/pool.js';
import { env } from '../config/env.js';
import { ValidationError, NotFoundError } from './app-error.js';
import { findRolesByIds } from '../repositories/role.repository.js';
import { userHasNamedRole } from '../repositories/user.repository.js';
import { userHasSuperAdminRole } from '../services/permission.service.js';

const SCHEMA = env.pgSchema;
const RESERVED_ROLE_NAMES = new Set(['SUPER_ADMIN']);

export function assertRoleNameNotReserved(name) {
  if (RESERVED_ROLE_NAMES.has(String(name ?? '').trim())) {
    throw new ValidationError('Role name is reserved');
  }
}

export function isSuperAdminOnlyPermissionKey(permissionKey) {
  const key = String(permissionKey ?? '').toLowerCase();
  const prefix = `${CYBERSIO_PRODUCT_CODE}.${CYBERSIO_SUPER_ADMIN_ONLY_RESOURCE}.`;
  return key.startsWith(prefix);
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

export async function assertRoleIdsExcludeSuperAdmin(tenantId, roleIds) {
  if (!roleIds?.length) return;
  const roles = await findRolesByIds(tenantId, roleIds);
  if (roles.some((role) => role.name === 'SUPER_ADMIN')) {
    throw new ValidationError('SUPER_ADMIN cannot be assigned through this API');
  }
}

/** Non–super-admins must not see platform SUPER_ADMIN users (return 404). */
export async function assertSuperAdminUserVisibleToActor(req, tenantId, targetUserId) {
  const targetIsSuper = await userHasNamedRole(targetUserId, tenantId, 'SUPER_ADMIN');
  if (!targetIsSuper) return;
  const actorIsSuper = await userHasSuperAdminRole(req.user?.id, req.tenantId);
  if (!actorIsSuper) {
    throw new NotFoundError('User not found');
  }
}

async function isPlatformTenant(tenantId, client = null) {
  const q = client ? client.query.bind(client) : query;
  const result = await q(
    `SELECT 1 FROM ${SCHEMA}.tenants t
     WHERE t.id = $1 AND t.deleted_at IS NULL AND t.settings->>'is_platform' = 'true'
     LIMIT 1`,
    [tenantId]
  );
  return result.rows.length > 0;
}

async function lockSuperAdminRoleRow(tenantId, client = null) {
  const q = client ? client.query.bind(client) : query;
  await q(
    `SELECT id FROM ${SCHEMA}.roles
     WHERE tenant_id = $1 AND name = 'SUPER_ADMIN' AND deleted_at IS NULL
     FOR UPDATE`,
    [tenantId],
    client ? undefined : { isWrite: true }
  );
}

/** Active users holding SUPER_ADMIN in this tenant. */
async function countActiveSuperAdminHolders(tenantId, client = null) {
  const q = client ? client.query.bind(client) : query;
  const result = await q(
    `SELECT COUNT(DISTINCT u.id)::int AS cnt
     FROM ${SCHEMA}.users u
     INNER JOIN ${SCHEMA}.user_roles ur ON ur.user_id = u.id
     INNER JOIN ${SCHEMA}.roles r ON r.id = ur.role_id
     WHERE u.tenant_id = $1
       AND u.deleted_at IS NULL
       AND u.status = 'active'
       AND r.tenant_id = $1
       AND r.name = 'SUPER_ADMIN'
       AND r.deleted_at IS NULL`,
    [tenantId]
  );
  return Number(result.rows[0]?.cnt ?? 0);
}

function retentionError() {
  return new ValidationError(
    'Cannot remove or deactivate the last active SUPER_ADMIN on the platform tenant'
  );
}

/**
 * Reject updates that would leave the platform tenant with zero active SUPER_ADMIN users.
 * Call inside a transaction when client is provided (role row locked).
 */
export async function assertSuperAdminRetention(
  tenantId,
  userId,
  { nextRoleIds, nextUserStatus, deleting } = {},
  client = null
) {
  if (!(await isPlatformTenant(tenantId, client))) return;

  const hasSuper = await userHasNamedRole(userId, tenantId, 'SUPER_ADMIN', client);
  if (!hasSuper) return;

  let willStripSuper = Boolean(deleting);
  if (!willStripSuper && nextUserStatus === 'inactive') {
    willStripSuper = true;
  }
  if (!willStripSuper && nextRoleIds !== undefined) {
    const roles = await findRolesByIds(tenantId, nextRoleIds, client);
    willStripSuper = !roles.some((role) => role.name === 'SUPER_ADMIN');
  }
  if (!willStripSuper) return;

  await lockSuperAdminRoleRow(tenantId, client);
  const holders = await countActiveSuperAdminHolders(tenantId, client);
  if (holders <= 1) {
    throw retentionError();
  }
}