import { query } from '../database/pool.js';
import { env } from '../config/env.js';
import { extractPaginatedRows } from '../lib/pagination.js';
import { superAdminOnlyPermissionLikePatterns } from '../lib/super-admin-only-permissions.js';

const SCHEMA = env.pgSchema;

// Intent: role gates must match getMe / resolveUserPermissions (direct, profile, group).
async function userHasNamedRole(userId, tenantId, roleName) {
  const result = await query(
    `SELECT 1
     FROM ${SCHEMA}.roles r
     WHERE r.tenant_id = $2
       AND r.name = $3
       AND r.deleted_at IS NULL
       AND (
         r.id IN (SELECT role_id FROM ${SCHEMA}.user_roles WHERE user_id = $1)
         OR r.id IN (
           SELECT pr.role_id FROM ${SCHEMA}.profile_roles pr
           INNER JOIN ${SCHEMA}.user_profiles up ON up.profile_id = pr.profile_id
           WHERE up.user_id = $1 AND pr.tenant_id = $2
         )
         OR r.id IN (
           SELECT gr.role_id FROM ${SCHEMA}.group_roles gr
           INNER JOIN ${SCHEMA}.user_groups ug ON ug.group_id = gr.group_id
           WHERE ug.user_id = $1 AND gr.tenant_id = $2
         )
       )
     LIMIT 1`,
    [userId, tenantId, roleName]
  );
  return result.rows.length > 0;
}

export async function userHasSuperAdminRole(userId, tenantId) {
  return userHasNamedRole(userId, tenantId, 'SUPER_ADMIN');
}

export async function userHasTenantAdminRole(userId, tenantId) {
  return userHasNamedRole(userId, tenantId, 'TENANT_ADMIN');
}

export async function resolveUserPermissions(userId, tenantId) {
  const result = await query(
    `SELECT DISTINCT p.permission_key
     FROM ${SCHEMA}.permissions p
     INNER JOIN ${SCHEMA}.role_permissions rp ON rp.permission_id = p.id
     INNER JOIN ${SCHEMA}.roles r ON r.id = rp.role_id AND r.tenant_id = $2 AND r.deleted_at IS NULL
     WHERE p.is_enabled = true
       AND (
         r.id IN (SELECT role_id FROM ${SCHEMA}.user_roles WHERE user_id = $1)
         OR r.id IN (
           SELECT gr.role_id FROM ${SCHEMA}.group_roles gr
           INNER JOIN ${SCHEMA}.user_groups ug ON ug.group_id = gr.group_id
           WHERE ug.user_id = $1 AND gr.tenant_id = $2
         )
         OR r.id IN (
           SELECT pr.role_id FROM ${SCHEMA}.profile_roles pr
           INNER JOIN ${SCHEMA}.user_profiles up ON up.profile_id = pr.profile_id
           WHERE up.user_id = $1 AND pr.tenant_id = $2
         )
       )`,
    [userId, tenantId]
  );

  return new Set(result.rows.map((row) => row.permission_key));
}

export async function listPermissions({ productId, search, limit, offset, includeDisabled }) {
  const params = [];
  const conditions = [];
  if (includeDisabled === 'all') {
    /* no status filter */
  } else if (includeDisabled === 'disabled') {
    conditions.push('p.is_enabled = false');
  } else {
    conditions.push('p.is_enabled = true');
  }

  // SUPER_ADMIN receives these from grantAllEnabledPermissionsToRole, not this catalog.
  params.push(superAdminOnlyPermissionLikePatterns());
  conditions.push(`p.permission_key NOT LIKE ALL($${params.length}::text[])`);

  if (productId === 'null' || productId === 'platform') {
    conditions.push('p.product_id IS NULL');
  } else if (productId) {
    params.push(productId);
    conditions.push(`p.product_id = $${params.length}`);
  }
  if (search) {
    params.push(`%${search}%`);
    conditions.push(`(p.permission_key ILIKE $${params.length} OR p.description ILIKE $${params.length})`);
  }

  const lim = Math.min(Math.max(parseInt(limit ?? '5000', 10) || 5000, 1), 10000);
  const off = Math.max(parseInt(offset ?? '0', 10) || 0, 0);
  const limitParam = params.length + 1;
  const offsetParam = params.length + 2;
  params.push(lim, off);

  const whereClause = conditions.length ? conditions.join(' AND ') : 'true';

  const result = await query(
    `SELECT p.id, p.permission_key, p.description, p.is_enabled,
            prod.code AS product_code, prod.name AS product_name,
            res.code AS resource_code, res.name AS resource_name,
            act.code AS action_code,
            COUNT(*) OVER()::int AS total_count
     FROM ${SCHEMA}.permissions p
     INNER JOIN ${SCHEMA}.products prod ON prod.id = p.product_id
     INNER JOIN ${SCHEMA}.resources res ON res.id = p.resource_id
     INNER JOIN ${SCHEMA}.actions act ON act.id = p.action_id
     WHERE ${whereClause}
     ORDER BY p.permission_key ASC
     LIMIT $${limitParam} OFFSET $${offsetParam}`,
    params
  );

  return extractPaginatedRows(result.rows);
}

export async function getEffectivePermissionsForUser(userId, tenantId) {
  const permissions = await resolveUserPermissions(userId, tenantId);
  return [...permissions].sort();
}
