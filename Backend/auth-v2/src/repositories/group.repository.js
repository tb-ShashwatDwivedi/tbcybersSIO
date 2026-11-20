import { query } from '../database/pool.js';
import { env } from '../config/env.js';
import { sqlUserHoldsSuperAdmin, SUPER_ADMIN_ROLE_NAME } from '../lib/super-admin-sql.js';

const SCHEMA = env.pgSchema;

export async function listGroups(tenantId, { search, status, limit, offset }) {
  const params = [tenantId];
  let where = 'g.tenant_id = $1';

  if (search) {
    params.push(`%${search}%`);
    where += ` AND g.name ILIKE $${params.length}`;
  }
  if (status === 'active') {
    where += ' AND g.is_enabled = TRUE';
  } else if (status === 'inactive') {
    where += ' AND g.is_enabled = FALSE';
  }

  params.push(limit, offset);

  const result = await query(
    `SELECT g.id, g.tenant_id, g.name, g.description, g.source, g.is_enabled, g.created_at, g.updated_at,
            (SELECT COUNT(*)::int FROM ${SCHEMA}.user_groups ug
             WHERE ug.group_id = g.id
               AND NOT ${sqlUserHoldsSuperAdmin('ug.user_id', 'g.tenant_id')}) AS member_count,
            (SELECT COUNT(*)::int FROM ${SCHEMA}.group_roles gr
             WHERE gr.group_id = g.id
               AND NOT EXISTS (
                 SELECT 1 FROM ${SCHEMA}.roles hidden_sa_role
                 WHERE hidden_sa_role.id = gr.role_id AND hidden_sa_role.name = '${SUPER_ADMIN_ROLE_NAME}'
               )) AS role_count,
            COUNT(*) OVER()::int AS total_count
     FROM ${SCHEMA}.groups g
     WHERE ${where}
     ORDER BY g.name ASC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  return result.rows;
}

export async function findById(tenantId, groupId) {
  const result = await query(
    `SELECT id, tenant_id, name, description, source, is_enabled, external_dn, created_at, updated_at
     FROM ${SCHEMA}.groups
     WHERE id = $1 AND tenant_id = $2`,
    [groupId, tenantId]
  );
  return result.rows[0] || null;
}

export async function createGroup(tenantId, data) {
  const result = await query(
    `INSERT INTO ${SCHEMA}.groups (tenant_id, name, description, source, is_enabled)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, tenant_id, name, description, source, is_enabled, created_at`,
    [tenantId, data.name, data.description || null, data.source || 'local', data.isEnabled ?? true],
    { isWrite: true }
  );
  return result.rows[0];
}

export async function updateGroup(tenantId, groupId, data) {
  const result = await query(
    `UPDATE ${SCHEMA}.groups
     SET name = COALESCE($3, name),
         description = COALESCE($4, description),
         is_enabled = COALESCE($5, is_enabled),
         updated_at = now()
     WHERE id = $1 AND tenant_id = $2
     RETURNING id, tenant_id, name, description, source, is_enabled, updated_at`,
    [groupId, tenantId, data.name, data.description, data.isEnabled],
    { isWrite: true }
  );
  return result.rows[0] || null;
}

export async function deleteGroup(tenantId, groupId) {
  const result = await query(
    `DELETE FROM ${SCHEMA}.groups WHERE id = $1 AND tenant_id = $2 RETURNING id`,
    [groupId, tenantId],
    { isWrite: true }
  );
  return result.rows[0] || null;
}

export async function getGroupRoles(tenantId, groupId) {
  const result = await query(
    `SELECT r.id, r.name, r.description, r.status
     FROM ${SCHEMA}.group_roles gr
     INNER JOIN ${SCHEMA}.roles r ON r.id = gr.role_id AND r.tenant_id = gr.tenant_id
     WHERE gr.group_id = $1 AND gr.tenant_id = $2 AND r.deleted_at IS NULL
       AND r.name <> '${SUPER_ADMIN_ROLE_NAME}'
     ORDER BY r.name ASC`,
    [groupId, tenantId]
  );
  return result.rows;
}

export async function getMembers(tenantId, groupId) {
  const result = await query(
    `SELECT u.id, u.username, u.email, u.display_name, u.status
     FROM ${SCHEMA}.user_groups ug
     INNER JOIN ${SCHEMA}.users u ON u.id = ug.user_id
     INNER JOIN ${SCHEMA}.groups g ON g.id = ug.group_id
     WHERE ug.group_id = $1 AND g.tenant_id = $2 AND u.deleted_at IS NULL
       AND NOT ${sqlUserHoldsSuperAdmin('u.id', 'g.tenant_id')}`,
    [groupId, tenantId]
  );
  return result.rows;
}

export async function setMembers(groupId, userIds) {
  await query(`DELETE FROM ${SCHEMA}.user_groups WHERE group_id = $1`, [groupId], { isWrite: true });
  for (const userId of userIds) {
    await query(
      `INSERT INTO ${SCHEMA}.user_groups (user_id, group_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [userId, groupId],
      { isWrite: true }
    );
  }
}

export async function setGroupRoles(tenantId, groupId, roleIds, assignedBy) {
  await query(
    `DELETE FROM ${SCHEMA}.group_roles WHERE group_id = $1 AND tenant_id = $2`,
    [groupId, tenantId],
    { isWrite: true }
  );
  for (const roleId of roleIds) {
    await query(
      `INSERT INTO ${SCHEMA}.group_roles (tenant_id, group_id, role_id, assigned_by)
       VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING`,
      [tenantId, groupId, roleId, assignedBy],
      { isWrite: true }
    );
  }
}
