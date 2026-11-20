import { query } from '../database/pool.js';
import { env } from '../config/env.js';
import { sqlUserHoldsSuperAdmin, SUPER_ADMIN_ROLE_NAME } from '../lib/super-admin-sql.js';

const SCHEMA = env.pgSchema;

export async function listProfiles(tenantId, { search, productId, limit, offset }) {
  const params = [tenantId];
  let where = 'p.tenant_id = $1';

  if (search) {
    params.push(`%${search}%`);
    where += ` AND (p.name ILIKE $${params.length} OR p.description ILIKE $${params.length})`;
  }
  if (productId === 'null' || productId === 'platform') {
    where += ' AND p.product_id IS NULL';
  } else if (productId) {
    params.push(productId);
    where += ` AND p.product_id = $${params.length}`;
  }

  params.push(limit, offset);

  const result = await query(
    `SELECT p.id, p.tenant_id, p.product_id, p.name, p.description, p.attributes, p.created_at, p.updated_at,
            prod.code AS product_code,
            prod.name AS product_name,
            (SELECT COUNT(*)::int FROM ${SCHEMA}.user_profiles up
             WHERE up.profile_id = p.id
               AND NOT ${sqlUserHoldsSuperAdmin('up.user_id', 'p.tenant_id')}) AS user_count,
            (SELECT COUNT(*)::int FROM ${SCHEMA}.profile_roles pr
             WHERE pr.profile_id = p.id AND pr.tenant_id = p.tenant_id
               AND NOT EXISTS (
                 SELECT 1 FROM ${SCHEMA}.roles hidden_sa_role
                 WHERE hidden_sa_role.id = pr.role_id AND hidden_sa_role.name = '${SUPER_ADMIN_ROLE_NAME}'
               )) AS role_count,
            COUNT(*) OVER()::int AS total_count
     FROM ${SCHEMA}.profiles p
     LEFT JOIN ${SCHEMA}.products prod ON prod.id = p.product_id
     WHERE ${where}
     ORDER BY COALESCE(prod.code, ''), p.name ASC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  return result.rows;
}

export async function findById(tenantId, profileId) {
  const result = await query(
    `SELECT p.id, p.tenant_id, p.product_id, p.name, p.description, p.attributes, p.created_at, p.updated_at,
            prod.code AS product_code,
            prod.name AS product_name
     FROM ${SCHEMA}.profiles p
     LEFT JOIN ${SCHEMA}.products prod ON prod.id = p.product_id
     WHERE p.id = $1 AND p.tenant_id = $2`,
    [profileId, tenantId]
  );
  return result.rows[0] || null;
}

export async function findProfilesByIds(tenantId, profileIds, client = null) {
  if (!profileIds?.length) return [];
  const q = client ? client.query.bind(client) : query;
  const result = await q(
    `SELECT id FROM ${SCHEMA}.profiles WHERE tenant_id = $1 AND id = ANY($2::uuid[])`,
    [tenantId, profileIds],
    client ? undefined : undefined
  );
  return result.rows;
}

export async function createProfile(tenantId, data) {
  const result = await query(
    `INSERT INTO ${SCHEMA}.profiles (tenant_id, product_id, name, description, attributes)
     VALUES ($1, $2, $3, $4, $5::jsonb)
     RETURNING id, tenant_id, product_id, name, description, attributes, created_at`,
    [
      tenantId,
      data.productId || null,
      data.name,
      data.description || null,
      JSON.stringify(data.attributes || {}),
    ],
    { isWrite: true }
  );
  return findById(tenantId, result.rows[0].id);
}

export async function updateProfile(tenantId, profileId, data) {
  const result = await query(
    `UPDATE ${SCHEMA}.profiles
     SET name = COALESCE($3, name),
         description = COALESCE($4, description),
         product_id = CASE WHEN $5::boolean THEN $6 ELSE product_id END,
         attributes = COALESCE($7::jsonb, attributes),
         updated_at = now()
     WHERE id = $1 AND tenant_id = $2
     RETURNING id, tenant_id, product_id, name, description, attributes, updated_at`,
    [
      profileId,
      tenantId,
      data.name,
      data.description,
      data.productId !== undefined,
      data.productId ?? null,
      data.attributes ? JSON.stringify(data.attributes) : null,
    ],
    { isWrite: true }
  );
  if (!result.rows[0]) return null;
  return findById(tenantId, profileId);
}

export async function deleteProfile(tenantId, profileId) {
  await query(
    `DELETE FROM ${SCHEMA}.user_profiles WHERE profile_id = $1`,
    [profileId],
    { isWrite: true }
  );
  await query(
    `UPDATE ${SCHEMA}.jit_provisioning_rules SET assign_profile_id = NULL WHERE assign_profile_id = $1`,
    [profileId],
    { isWrite: true }
  );
  await query(
    `DELETE FROM ${SCHEMA}.profile_roles WHERE profile_id = $1 AND tenant_id = $2`,
    [profileId, tenantId],
    { isWrite: true }
  );
  const result = await query(
    `DELETE FROM ${SCHEMA}.profiles WHERE id = $1 AND tenant_id = $2 RETURNING id`,
    [profileId, tenantId],
    { isWrite: true }
  );
  return result.rows[0] || null;
}

export async function getProfileRoles(tenantId, profileId) {
  const result = await query(
    `SELECT r.id, r.name, r.description, r.status, r.product_id, prod.code AS product_code
     FROM ${SCHEMA}.profile_roles pr
     INNER JOIN ${SCHEMA}.roles r ON r.id = pr.role_id
     LEFT JOIN ${SCHEMA}.products prod ON prod.id = r.product_id
     WHERE pr.profile_id = $1 AND pr.tenant_id = $2 AND r.deleted_at IS NULL
       AND r.name <> '${SUPER_ADMIN_ROLE_NAME}'
     ORDER BY r.name ASC`,
    [profileId, tenantId]
  );
  return result.rows;
}

export async function getProfileUsers(tenantId, profileId) {
  const result = await query(
    `SELECT u.id, u.username, u.email, u.display_name, u.status
     FROM ${SCHEMA}.user_profiles up
     INNER JOIN ${SCHEMA}.users u ON u.id = up.user_id
     INNER JOIN ${SCHEMA}.profiles p ON p.id = up.profile_id
     WHERE up.profile_id = $1 AND p.tenant_id = $2 AND u.deleted_at IS NULL
       AND NOT ${sqlUserHoldsSuperAdmin('u.id', 'p.tenant_id')}
     ORDER BY COALESCE(u.display_name, u.username) ASC`,
    [profileId, tenantId]
  );
  return result.rows;
}

export async function setProfileRoles(tenantId, profileId, roleIds, assignedBy) {
  await query(
    `DELETE FROM ${SCHEMA}.profile_roles WHERE profile_id = $1 AND tenant_id = $2`,
    [profileId, tenantId],
    { isWrite: true }
  );
  for (const roleId of roleIds) {
    await query(
      `INSERT INTO ${SCHEMA}.profile_roles (tenant_id, profile_id, role_id, assigned_by)
       VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING`,
      [tenantId, profileId, roleId, assignedBy],
      { isWrite: true }
    );
  }
}

/** Replaces users assigned to this profile. */
export async function setProfileUsers(profileId, userIds, assignedBy) {
  await query(
    `DELETE FROM ${SCHEMA}.user_profiles WHERE profile_id = $1`,
    [profileId],
    { isWrite: true }
  );
  for (const userId of userIds) {
    await query(
      `INSERT INTO ${SCHEMA}.user_profiles (user_id, profile_id, assigned_by)
       VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
      [userId, profileId, assignedBy],
      { isWrite: true }
    );
  }
}

/** Replaces profile assignments for a user within the tenant. */
export async function setUserProfiles(tenantId, userId, profileIds, assignedBy, client = null) {
  const q = client ? client.query.bind(client) : query;
  await q(
    `DELETE FROM ${SCHEMA}.user_profiles up
     USING ${SCHEMA}.profiles p
     WHERE up.user_id = $1 AND up.profile_id = p.id AND p.tenant_id = $2`,
    [userId, tenantId],
    client ? undefined : { isWrite: true }
  );

  for (const profileId of profileIds) {
    await q(
      `INSERT INTO ${SCHEMA}.user_profiles (user_id, profile_id, assigned_by)
       VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
      [userId, profileId, assignedBy],
      client ? undefined : { isWrite: true }
    );
  }
}
