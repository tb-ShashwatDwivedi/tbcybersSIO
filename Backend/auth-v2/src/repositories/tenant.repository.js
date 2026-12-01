import { query } from '../database/pool.js';
import { env } from '../config/env.js';

const SCHEMA = env.pgSchema;

export async function findBySlug(slug) {
  const result = await query(
    `SELECT id, name, slug, status, settings, created_at, updated_at
     FROM ${SCHEMA}.tenants
     WHERE slug = $1 AND deleted_at IS NULL`,
    [slug]
  );
  return result.rows[0] || null;
}

export async function findById(tenantId) {
  const result = await query(
    `SELECT id, name, slug, status, settings, created_at, updated_at
     FROM ${SCHEMA}.tenants
     WHERE id = $1 AND deleted_at IS NULL`,
    [tenantId]
  );
  return result.rows[0] || null;
}

/** Intent: role-by-permission-keys automation provisions every non-deleted tenant. */
export async function listActiveTenantIds() {
  const result = await query(
    `SELECT id FROM ${SCHEMA}.tenants WHERE deleted_at IS NULL ORDER BY created_at ASC`
  );
  return result.rows.map((row) => row.id);
}

export async function listTenants({ search, status, limit, offset }) {
  const params = [];
  let where = 'deleted_at IS NULL';

  if (search) {
    params.push(`%${search}%`);
    where += ` AND (name ILIKE $${params.length} OR slug ILIKE $${params.length})`;
  }
  if (status) {
    params.push(status);
    where += ` AND status = $${params.length}`;
  }

  params.push(limit, offset);

  const result = await query(
    `SELECT id, name, slug, status, settings, created_at, updated_at,
            COUNT(*) OVER()::int AS total_count
     FROM ${SCHEMA}.tenants
     WHERE ${where}
     ORDER BY created_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  return result.rows;
}

export async function createTenant(data, client = null) {
  const run = client
    ? (text, params) => client.query(text, params)
    : (text, params) => query(text, params, { isWrite: true });

  const result = await run(
    `INSERT INTO ${SCHEMA}.tenants (name, slug, status, settings)
     VALUES ($1, $2, $3, $4::jsonb)
     RETURNING id, name, slug, status, settings, created_at, updated_at`,
    [
      data.name,
      data.slug,
      data.status || 'active',
      JSON.stringify(data.settings || {}),
    ]
  );
  return result.rows[0];
}

export async function updateTenant(tenantId, data) {
  const result = await query(
    `UPDATE ${SCHEMA}.tenants
     SET name = COALESCE($2, name),
         slug = COALESCE($3, slug),
         status = COALESCE($4, status),
         settings = COALESCE($5::jsonb, settings),
         updated_at = now()
     WHERE id = $1 AND deleted_at IS NULL
     RETURNING id, name, slug, status, settings, created_at, updated_at`,
    [
      tenantId,
      data.name,
      data.slug,
      data.status,
      data.settings !== undefined ? JSON.stringify(data.settings) : null,
    ],
    { isWrite: true }
  );
  return result.rows[0] || null;
}

export async function softDeleteTenant(tenantId) {
  const result = await query(
    `UPDATE ${SCHEMA}.tenants
     SET deleted_at = now(), status = 'inactive', updated_at = now()
     WHERE id = $1 AND deleted_at IS NULL
     RETURNING id`,
    [tenantId],
    { isWrite: true }
  );
  return result.rows[0] || null;
}
