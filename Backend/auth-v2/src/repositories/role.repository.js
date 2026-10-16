import { query } from '../database/pool.js';
import { env } from '../config/env.js';

const SCHEMA = env.pgSchema;

export async function listRoles(tenantId, { search, status, limit, offset }) {
  const params = [tenantId];
  let where = 'tenant_id = $1 AND deleted_at IS NULL';

  if (search) {
    params.push(`%${search}%`);
    where += ` AND (name ILIKE $${params.length} OR description ILIKE $${params.length})`;
  }
  if (status) {
    params.push(status);
    where += ` AND status = $${params.length}`;
  }

  params.push(limit, offset);

  const result = await query(
    `SELECT id, tenant_id, name, description, status, is_system, created_at, updated_at,
            COUNT(*) OVER()::int AS total_count
     FROM ${SCHEMA}.roles
     WHERE ${where}
     ORDER BY name ASC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  return result.rows;
}

export async function findById(tenantId, roleId) {
  const result = await query(
    `SELECT id, tenant_id, name, description, status, is_system, created_at, updated_at
     FROM ${SCHEMA}.roles
     WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL`,
    [roleId, tenantId]
  );
  return result.rows[0] || null;
}

export async function findByName(tenantId, name) {
  const result = await query(
    `SELECT id, tenant_id, name, description, status, is_system
     FROM ${SCHEMA}.roles
     WHERE tenant_id = $1 AND name = $2 AND deleted_at IS NULL`,
    [tenantId, name]
  );
  return result.rows[0] || null;
}

export async function createRole(tenantId, data) {
  const result = await query(
    `INSERT INTO ${SCHEMA}.roles (tenant_id, name, description, status, is_system)
     VALUES ($1, $2, $3, $4, false)
     RETURNING id, tenant_id, name, description, status, is_system, created_at`,
    [tenantId, data.name, data.description || null, data.status || 'active'],
    { isWrite: true }
  );
  return result.rows[0];
}

export async function updateRole(tenantId, roleId, data) {
  const result = await query(
    `UPDATE ${SCHEMA}.roles
     SET name = COALESCE($3, name),
         description = COALESCE($4, description),
         status = COALESCE($5, status),
         updated_at = now()
     WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL AND is_system = false
     RETURNING id, tenant_id, name, description, status, is_system, updated_at`,
    [roleId, tenantId, data.name, data.description, data.status],
    { isWrite: true }
  );
  return result.rows[0] || null;
}

/** Metadata update allowed for system roles (description only; use service-layer guards). */
export async function updateRoleDescription(tenantId, roleId, description) {
  const result = await query(
    `UPDATE ${SCHEMA}.roles
     SET description = $3, updated_at = now()
     WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL
     RETURNING id, tenant_id, name, description, status, is_system, updated_at`,
    [roleId, tenantId, description],
    { isWrite: true }
  );
  return result.rows[0] || null;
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
    `SELECT id FROM ${SCHEMA}.roles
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
