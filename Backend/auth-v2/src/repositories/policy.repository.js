import { query } from '../database/pool.js';
import { env } from '../config/env.js';

const SCHEMA = env.pgSchema;

export async function listPolicies(tenantId, { status, limit, offset }) {
  const params = [tenantId];
  let where = 'tenant_id = $1 AND deleted_at IS NULL';

  if (status) {
    params.push(status);
    where += ` AND status = $${params.length}`;
  }

  params.push(limit, offset);

  const result = await query(
    `SELECT id, tenant_id, name, description, status, priority, effect, conditions, applies_to, created_at, updated_at,
            COUNT(*) OVER()::int AS total_count
     FROM ${SCHEMA}.policies
     WHERE ${where}
     ORDER BY priority ASC, created_at ASC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  return result.rows;
}

export async function findById(tenantId, policyId) {
  const result = await query(
    `SELECT id, tenant_id, name, description, status, priority, effect, conditions, applies_to, created_at, updated_at
     FROM ${SCHEMA}.policies
     WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL`,
    [policyId, tenantId]
  );
  return result.rows[0] || null;
}

export async function createPolicy(tenantId, data) {
  const result = await query(
    `INSERT INTO ${SCHEMA}.policies (tenant_id, name, description, status, priority, effect, conditions, applies_to)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb)
     RETURNING id, tenant_id, name, description, status, priority, effect, conditions, applies_to, created_at`,
    [
      tenantId,
      data.name,
      data.description || null,
      data.status || 'active',
      data.priority ?? 100,
      data.effect,
      JSON.stringify(data.conditions || {}),
      data.appliesTo ? JSON.stringify(data.appliesTo) : null,
    ],
    { isWrite: true }
  );
  return result.rows[0];
}

export async function updatePolicy(tenantId, policyId, data) {
  const result = await query(
    `UPDATE ${SCHEMA}.policies
     SET name = COALESCE($3, name),
         description = COALESCE($4, description),
         status = COALESCE($5, status),
         priority = COALESCE($6, priority),
         effect = COALESCE($7, effect),
         conditions = COALESCE($8::jsonb, conditions),
         applies_to = COALESCE($9::jsonb, applies_to),
         updated_at = now()
     WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL
     RETURNING id, tenant_id, name, description, status, priority, effect, conditions, applies_to, updated_at`,
    [
      policyId,
      tenantId,
      data.name,
      data.description,
      data.status,
      data.priority,
      data.effect,
      data.conditions ? JSON.stringify(data.conditions) : null,
      data.appliesTo ? JSON.stringify(data.appliesTo) : null,
    ],
    { isWrite: true }
  );
  return result.rows[0] || null;
}

export async function softDeletePolicy(tenantId, policyId) {
  const result = await query(
    `UPDATE ${SCHEMA}.policies SET deleted_at = now(), status = 'inactive', updated_at = now()
     WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL
     RETURNING id`,
    [policyId, tenantId],
    { isWrite: true }
  );
  return result.rows[0] || null;
}
