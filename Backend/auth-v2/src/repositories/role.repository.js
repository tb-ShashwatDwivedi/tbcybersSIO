import { query } from '../database/pool.js';
import { env } from '../config/env.js';
import { SUPER_ADMIN_ROLE_NAME } from '../lib/super-admin-sql.js';

const SCHEMA = env.pgSchema;

// Intent: role reads include tenant_name so clients are not left with only tenant_id.
const roleSelect = `
  SELECT r.id, r.tenant_id, tn.name AS tenant_name, r.product_id, r.name, r.description, r.status, r.is_system,
         r.created_at, r.updated_at,
         prod.code AS product_code,
         prod.name AS product_name`;

const roleFrom = `
  FROM ${SCHEMA}.roles r
  LEFT JOIN ${SCHEMA}.tenants tn ON tn.id = r.tenant_id
  LEFT JOIN ${SCHEMA}.products prod ON prod.id = r.product_id`;

export async function listRoles(tenantId, { search, status, productId, limit, offset }) {
  const params = [tenantId];
  let where = `r.tenant_id = $1 AND r.deleted_at IS NULL AND r.name <> '${SUPER_ADMIN_ROLE_NAME}'`;

  if (search) {
    params.push(`%${search}%`);
    where += ` AND (r.name ILIKE $${params.length} OR r.description ILIKE $${params.length})`;
  }
  if (status) {
    params.push(status);
    where += ` AND r.status = $${params.length}`;
  }
  if (productId === 'null' || productId === 'platform') {
    where += ' AND r.product_id IS NULL';
  } else if (productId) {
    params.push(productId);
    where += ` AND r.product_id = $${params.length}`;
  }

  params.push(limit, offset);

  const result = await query(
    `${roleSelect},
            COUNT(*) OVER()::int AS total_count
     ${roleFrom}
     WHERE ${where}
     ORDER BY COALESCE(prod.code, ''), r.name ASC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  return result.rows;
}

export async function findById(tenantId, roleId) {
  const result = await query(
    `${roleSelect}
     ${roleFrom}
     WHERE r.id = $1 AND r.tenant_id = $2 AND r.deleted_at IS NULL`,
    [roleId, tenantId]
  );
  return result.rows[0] || null;
}

export async function findByName(tenantId, name, productId) {
  const params = [tenantId, name];
  let sql = `${roleSelect}
     ${roleFrom}
     WHERE r.tenant_id = $1 AND r.name = $2 AND r.deleted_at IS NULL`;
  if (productId) {
    params.push(productId);
    sql += ` AND r.product_id = $${params.length}`;
  }
  const result = await query(sql, params);
  return result.rows[0] || null;
}

export async function createRole(tenantId, data) {
  const result = await query(
    `INSERT INTO ${SCHEMA}.roles (tenant_id, product_id, name, description, status, is_system)
     VALUES ($1, $2, $3, $4, $5, false)
     RETURNING id, tenant_id, product_id, name, description, status, is_system, created_at`,
    [tenantId, data.productId, data.name, data.description || null, data.status || 'active'],
    { isWrite: true }
  );
  return findById(tenantId, result.rows[0].id);
}

export async function updateRole(tenantId, roleId, data) {
  const result = await query(
    `UPDATE ${SCHEMA}.roles
     SET name = COALESCE($3, name),
         description = COALESCE($4, description),
         status = COALESCE($5, status),
         product_id = CASE WHEN $6::boolean THEN $7 ELSE product_id END,
         updated_at = now()
     WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL AND is_system = false
     RETURNING id`,
    [
      roleId,
      tenantId,
      data.name,
      data.description,
      data.status,
      data.productId !== undefined,
      data.productId ?? null,
    ],
    { isWrite: true }
  );
  if (!result.rows[0]) return null;
  return findById(tenantId, roleId);
}

/** Metadata update allowed for system roles (description only; use service-layer guards). */
export async function updateRoleDescription(tenantId, roleId, description) {
  const result = await query(
    `UPDATE ${SCHEMA}.roles
     SET description = $3, updated_at = now()
     WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL
     RETURNING id`,
    [roleId, tenantId, description],
    { isWrite: true }
  );
  if (!result.rows[0]) return null;
  return findById(tenantId, roleId);
}

export async function softDeleteRole(tenantId, roleId) {
  const result = await query(
    `UPDATE ${SCHEMA}.roles
     SET deleted_at = now(), status = 'inactive', updated_at = now()
     WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL AND is_system = false
     RETURNING id`,
    [roleId, tenantId],
    { isWrite: true }
  );
  return result.rows[0] || null;
}

export async function getRolePermissions(tenantId, roleId) {
  const result = await query(
    `SELECT p.id, p.permission_key, p.description
     FROM ${SCHEMA}.role_permissions rp
     INNER JOIN ${SCHEMA}.permissions p ON p.id = rp.permission_id
     INNER JOIN ${SCHEMA}.roles r ON r.id = rp.role_id
     WHERE rp.role_id = $1 AND r.tenant_id = $2`,
    [roleId, tenantId]
  );
  return result.rows;
}

export async function findRolesByIds(tenantId, roleIds, client = null) {
  if (!roleIds?.length) return [];
  const q = client ? client.query.bind(client) : query;
  const result = await q(
    `SELECT id, product_id, name FROM ${SCHEMA}.roles
     WHERE tenant_id = $1 AND id = ANY($2::uuid[]) AND deleted_at IS NULL`,
    [tenantId, roleIds]
  );
  return result.rows;
}

export async function findPermissionIds(permissionIds) {
  if (!permissionIds?.length) return [];
  const result = await query(
    `SELECT id FROM ${SCHEMA}.permissions
     WHERE id = ANY($1::uuid[]) AND is_enabled = true`,
    [permissionIds]
  );
  return result.rows.map((row) => row.id);
}

export async function findPermissionIdsForProduct(permissionIds, productId) {
  if (!permissionIds?.length) return [];
  const result = await query(
    `SELECT id FROM ${SCHEMA}.permissions
     WHERE id = ANY($1::uuid[]) AND is_enabled = true AND product_id = $2`,
    [permissionIds, productId]
  );
  return result.rows.map((row) => row.id);
}

export async function findPermissionKeysByIds(permissionIds) {
  if (!permissionIds?.length) return [];
  const result = await query(
    `SELECT permission_key FROM ${SCHEMA}.permissions
     WHERE id = ANY($1::uuid[])`,
    [permissionIds]
  );
  return result.rows.map((row) => row.permission_key);
}

/** Resolve enabled catalog rows by permission_key (used by POST /roles/by-permission-keys). */
export async function findEnabledPermissionsByKeys(permissionKeys) {
  if (!permissionKeys?.length) return [];
  const result = await query(
    `SELECT id, permission_key FROM ${SCHEMA}.permissions
     WHERE permission_key = ANY($1::text[]) AND is_enabled = true`,
    [permissionKeys]
  );
  return result.rows;
}

export async function setRolePermissions(tenantId, roleId, permissionIds, assignedBy) {
  await query(
    `DELETE FROM ${SCHEMA}.role_permissions
     WHERE role_id = $1
       AND role_id IN (SELECT id FROM ${SCHEMA}.roles WHERE id = $1 AND tenant_id = $2)`,
    [roleId, tenantId],
    { isWrite: true }
  );

  for (const permissionId of permissionIds) {
    await query(
      `INSERT INTO ${SCHEMA}.role_permissions (role_id, permission_id, assigned_by)
       VALUES ($1, $2, $3)
       ON CONFLICT DO NOTHING`,
      [roleId, permissionId, assignedBy],
      { isWrite: true }
    );
  }
}

export async function assignUserRole(userId, roleId, assignedBy, client = null) {
  const q = client ? client.query.bind(client) : query;
  await q(
    `INSERT INTO ${SCHEMA}.user_roles (user_id, role_id, assigned_by)
     VALUES ($1, $2, $3)
     ON CONFLICT DO NOTHING`,
    [userId, roleId, assignedBy],
    client ? undefined : { isWrite: true }
  );
}

/** Replaces direct user role assignments for roles in this tenant. */
export async function setUserRoles(tenantId, userId, roleIds, assignedBy, client = null) {
  const q = client ? client.query.bind(client) : query;
  await q(
    `DELETE FROM ${SCHEMA}.user_roles ur
     USING ${SCHEMA}.roles r
     WHERE ur.user_id = $1 AND ur.role_id = r.id AND r.tenant_id = $2`,
    [userId, tenantId],
    client ? undefined : { isWrite: true }
  );

  for (const roleId of roleIds) {
    await q(
      `INSERT INTO ${SCHEMA}.user_roles (user_id, role_id, assigned_by)
       VALUES ($1, $2, $3)
       ON CONFLICT DO NOTHING`,
      [userId, roleId, assignedBy],
      client ? undefined : { isWrite: true }
    );
  }
}
