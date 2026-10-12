import { query } from '../database/pool.js';
import { env } from '../config/env.js';
import { extractPaginatedRows } from '../lib/pagination.js';

const SCHEMA = env.pgSchema;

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

export async function listPermissions({ productCode, search, limit, offset }) {
  const params = [];
  const conditions = ['p.is_enabled = true'];

  if (productCode) {
    params.push(productCode);
    conditions.push(`prod.code = $${params.length}`);
  }
  if (search) {
    params.push(`%${search}%`);
    conditions.push(`(p.permission_key ILIKE $${params.length} OR p.description ILIKE $${params.length})`);
  }

  params.push(limit, offset);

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
     WHERE ${conditions.join(' AND ')}
     ORDER BY p.permission_key ASC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  return extractPaginatedRows(result.rows);
}

export async function getEffectivePermissionsForUser(userId, tenantId) {
  const permissions = await resolveUserPermissions(userId, tenantId);
  return [...permissions].sort();
}
