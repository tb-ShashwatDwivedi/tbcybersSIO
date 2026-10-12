import { query } from '../database/pool.js';
import { env } from '../config/env.js';

const SCHEMA = env.pgSchema;

export async function listProfiles(tenantId, { search, limit, offset }) {
  const params = [tenantId];
  let where = 'tenant_id = $1';

  if (search) {
    params.push(`%${search}%`);
    where += ` AND name ILIKE $${params.length}`;
  }

  params.push(limit, offset);

  const result = await query(
    `SELECT p.id, p.tenant_id, p.product_id, p.name, p.description, p.attributes, p.created_at, p.updated_at,
            prod.code AS product_code,
            COUNT(*) OVER()::int AS total_count
     FROM ${SCHEMA}.profiles p
     LEFT JOIN ${SCHEMA}.products prod ON prod.id = p.product_id
     WHERE ${where}
     ORDER BY p.name ASC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  return result.rows;
}

export async function findById(tenantId, profileId) {
  const result = await query(
    `SELECT p.id, p.tenant_id, p.product_id, p.name, p.description, p.attributes, p.created_at, p.updated_at,
            prod.code AS product_code
     FROM ${SCHEMA}.profiles p
     LEFT JOIN ${SCHEMA}.products prod ON prod.id = p.product_id
     WHERE p.id = $1 AND p.tenant_id = $2`,
    [profileId, tenantId]
  );
  return result.rows[0] || null;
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
  return result.rows[0];
}

export async function updateProfile(tenantId, profileId, data) {
  const result = await query(
    `UPDATE ${SCHEMA}.profiles
     SET name = COALESCE($3, name),
         description = COALESCE($4, description),
         attributes = COALESCE($5::jsonb, attributes),
         updated_at = now()
     WHERE id = $1 AND tenant_id = $2
     RETURNING id, tenant_id, product_id, name, description, attributes, updated_at`,
    [
      profileId,
      tenantId,
      data.name,
      data.description,
      data.attributes ? JSON.stringify(data.attributes) : null,
    ],
    { isWrite: true }
  );
  return result.rows[0] || null;
}

export async function deleteProfile(tenantId, profileId) {
  const result = await query(
    `DELETE FROM ${SCHEMA}.profiles WHERE id = $1 AND tenant_id = $2 RETURNING id`,
    [profileId, tenantId],
    { isWrite: true }
  );
  return result.rows[0] || null;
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

export async function assignUsers(profileId, userIds, assignedBy) {
  for (const userId of userIds) {
    await query(
      `INSERT INTO ${SCHEMA}.user_profiles (user_id, profile_id, assigned_by)
       VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
      [userId, profileId, assignedBy],
      { isWrite: true }
    );
  }
}
