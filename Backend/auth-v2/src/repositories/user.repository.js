import { query } from '../database/pool.js';
import { env } from '../config/env.js';
import { sqlUserHoldsSuperAdmin } from '../lib/super-admin-sql.js';

const SCHEMA = env.pgSchema;

export async function userHasNamedRole(userId, tenantId, roleName, client = null) {
  const q = client ? client.query.bind(client) : query;
  const result = await q(
    `SELECT 1
     FROM ${SCHEMA}.roles r
     INNER JOIN ${SCHEMA}.user_roles ur ON ur.role_id = r.id
     WHERE ur.user_id = $1
       AND r.tenant_id = $2
       AND r.name = $3
       AND r.deleted_at IS NULL
     LIMIT 1`,
    [userId, tenantId, roleName]
  );
  return result.rows.length > 0;
}

export async function findById(tenantId, userId) {
  const result = await query(
    `SELECT id, tenant_id, username, email, display_name, organization, status, identity_source,
            last_login_at, created_at, updated_at
     FROM ${SCHEMA}.users
     WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL`,
    [userId, tenantId]
  );
  return result.rows[0] || null;
}

/** Includes soft-deleted rows (LDAP sync revive). */
export async function findByIdAny(tenantId, userId) {
  const result = await query(
    `SELECT id, tenant_id, username, email, display_name, organization, status, identity_source,
            last_login_at, created_at, updated_at, deleted_at
     FROM ${SCHEMA}.users
     WHERE id = $1 AND tenant_id = $2`,
    [userId, tenantId]
  );
  return result.rows[0] || null;
}

export async function findByUsername(tenantId, username) {
  const result = await query(
    `SELECT id, tenant_id, username, email, display_name, organization, status, identity_source
     FROM ${SCHEMA}.users
     WHERE tenant_id = $1 AND username = $2 AND deleted_at IS NULL`,
    [tenantId, username]
  );
  return result.rows[0] || null;
}

export async function findByIdGlobal(userId) {
  const result = await query(
    `SELECT id, tenant_id, username, email, display_name, organization, status, identity_source
     FROM ${SCHEMA}.users
     WHERE id = $1 AND deleted_at IS NULL`,
    [userId]
  );
  return result.rows[0] || null;
}

/** Active user by globally unique normalized email (login). */
export async function findByEmail(email) {
  const result = await query(
    `SELECT id, tenant_id, username, email, display_name, organization, status, identity_source
     FROM ${SCHEMA}.users
     WHERE lower(email) = $1 AND deleted_at IS NULL`,
    [email]
  );
  return result.rows[0] || null;
}

export async function listUsers(tenantId, { search, status, source, limit, offset }) {
  const params = [tenantId];
  let where = `users.tenant_id = $1 AND users.deleted_at IS NULL AND NOT ${sqlUserHoldsSuperAdmin('users.id', 'users.tenant_id')}`;

  
  if (search) {
    params.push(`%${search}%`);
    where += ` AND (username ILIKE $${params.length} OR email ILIKE $${params.length} OR display_name ILIKE $${params.length})`;
  }
  if (status) {
    params.push(status);
    where += ` AND status = $${params.length}`;
  }
  
  if (source) {
    params.push(source);
    where += ` AND identity_source = $${params.length}`;
  }
  params.push(limit, offset);
  
  // console.log("params", params);
  const result = await query(
    `SELECT id, tenant_id, username, email, display_name, organization, status, identity_source,
            last_login_at, created_at, updated_at,
            COUNT(*) OVER()::int AS total_count
     FROM ${SCHEMA}.users
     WHERE ${where}
     ORDER BY created_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  return result.rows;
}

export async function createUser(tenantId, data, client = null) {
  const q = client ? client.query.bind(client) : query;
  const result = await q(
    `INSERT INTO ${SCHEMA}.users
       (tenant_id, username, email, display_name, organization, status, identity_source)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id, tenant_id, username, email, display_name, organization, status, identity_source, created_at`,
    [
      tenantId,
      data.username,
      data.email,
      data.displayName || null,
      data.organization || null,
      data.status || 'active',
      data.identitySource || 'local',
    ],
    client ? undefined : { isWrite: true }
  );
  return result.rows[0];
}

export async function updateUser(tenantId, userId, data, client = null) {
  const q = client ? client.query.bind(client) : query;
  const result = await q(
    `UPDATE ${SCHEMA}.users
     SET username = COALESCE($3, username),
         email = COALESCE($4, email),
         display_name = COALESCE($5, display_name),
         status = COALESCE($6, status),
         organization = COALESCE($7, organization),
         updated_at = now()
     WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL
     RETURNING id, tenant_id, username, email, display_name, organization, status, identity_source, updated_at`,
    [
      userId,
      tenantId,
      data.username ?? null,
      data.email ?? null,
      data.displayName ?? null,
      data.status ?? null,
      data.organization !== undefined ? data.organization : null,
    ],
    client ? undefined : { isWrite: true }
  );
  return result.rows[0] || null;
}

/** Revive soft-deleted LDAP user and refresh profile fields. */
export async function reviveAndUpdateUser(tenantId, userId, data) {
  const result = await query(
    `UPDATE ${SCHEMA}.users
     SET deleted_at = NULL,
         status = 'active',
         username = COALESCE($3, username),
         email = COALESCE($4, email),
         display_name = COALESCE($5, display_name),
         organization = COALESCE($6, organization),
         updated_at = now()
     WHERE id = $1 AND tenant_id = $2
     RETURNING id, tenant_id, username, email, display_name, organization, status, identity_source, updated_at`,
    [
      userId,
      tenantId,
      data.username ?? null,
      data.email ?? null,
      data.displayName ?? null,
      data.organization !== undefined ? data.organization : null,
    ],
    { isWrite: true }
  );
  return result.rows[0] || null;
}

export async function softDeleteUser(tenantId, userId, client = null) {
  const runner = client ? client.query.bind(client) : query;
  const result = await runner(
    `UPDATE ${SCHEMA}.users
     SET deleted_at = now(), status = 'inactive', updated_at = now()
     WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL
     RETURNING id`,
    [userId, tenantId],
    client ? undefined : { isWrite: true }
  );
  return result.rows[0] || null;
}

export async function getUserRoles(tenantId, userId) {
  const result = await query(
    `SELECT r.id, r.name, r.description, r.status, r.product_id, prod.code AS product_code
     FROM ${SCHEMA}.user_roles ur
     INNER JOIN ${SCHEMA}.roles r ON r.id = ur.role_id
     LEFT JOIN ${SCHEMA}.products prod ON prod.id = r.product_id
     WHERE ur.user_id = $1 AND r.tenant_id = $2 AND r.deleted_at IS NULL`,
    [userId, tenantId]
  );
  return result.rows;
}

/** Direct user_roles plus roles granted through the user's profiles and groups. */
export async function getEffectiveUserRoles(tenantId, userId) {
  const result = await query(
    `SELECT DISTINCT ON (r.id) r.id, r.name, r.description, r.status, r.product_id, prod.code AS product_code
     FROM ${SCHEMA}.roles r
     LEFT JOIN ${SCHEMA}.products prod ON prod.id = r.product_id
     WHERE r.tenant_id = $2
       AND r.deleted_at IS NULL
       AND (
         r.id IN (SELECT role_id FROM ${SCHEMA}.user_roles WHERE user_id = $1)
         OR r.id IN (
           SELECT pr.role_id
           FROM ${SCHEMA}.profile_roles pr
           INNER JOIN ${SCHEMA}.user_profiles up ON up.profile_id = pr.profile_id
           WHERE up.user_id = $1 AND pr.tenant_id = $2
         )
         OR r.id IN (
           SELECT gr.role_id
           FROM ${SCHEMA}.group_roles gr
           INNER JOIN ${SCHEMA}.user_groups ug ON ug.group_id = gr.group_id
           WHERE ug.user_id = $1 AND gr.tenant_id = $2
         )
       )
     ORDER BY r.id, r.name`,
    [userId, tenantId]
  );
  return result.rows;
}

export async function getUserGroups(tenantId, userId) {
  const result = await query(
    `SELECT g.id, g.name, g.description, g.source, g.is_enabled
     FROM ${SCHEMA}.user_groups ug
     INNER JOIN ${SCHEMA}.groups g ON g.id = ug.group_id
     WHERE ug.user_id = $1 AND g.tenant_id = $2`,
    [userId, tenantId]
  );
  return result.rows;
}

export async function getUserProfiles(tenantId, userId) {
  const result = await query(
    `SELECT p.id, p.name, p.description, p.product_id, p.attributes, prod.code AS product_code
     FROM ${SCHEMA}.user_profiles up
     INNER JOIN ${SCHEMA}.profiles p ON p.id = up.profile_id
     LEFT JOIN ${SCHEMA}.products prod ON prod.id = p.product_id
     WHERE up.user_id = $1 AND p.tenant_id = $2`,
    [userId, tenantId]
  );
  return result.rows;
}

/** Profiles for many users in one query (list users). */
export async function getProfilesForUserIds(tenantId, userIds) {
  if (!userIds?.length) return [];
  const result = await query(
    `SELECT up.user_id, p.id, p.name, p.description, p.product_id, p.attributes, prod.code AS product_code
     FROM ${SCHEMA}.user_profiles up
     INNER JOIN ${SCHEMA}.profiles p ON p.id = up.profile_id
     LEFT JOIN ${SCHEMA}.products prod ON prod.id = p.product_id
     WHERE p.tenant_id = $1 AND up.user_id = ANY($2::uuid[])
     ORDER BY p.name`,
    [tenantId, userIds]
  );
  return result.rows;
}
