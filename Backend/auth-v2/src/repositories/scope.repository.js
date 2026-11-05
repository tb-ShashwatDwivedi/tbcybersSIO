import { query } from '../database/pool.js';
import { env } from '../config/env.js';

const SCHEMA = env.pgSchema;

const SCOPE_TYPE_MAP = {
  Tenant: 'TENANT',
  Product: 'PRODUCT',
  'Asset/Object': 'ASSET',
  TENANT: 'TENANT',
  PRODUCT: 'PRODUCT',
  ASSET: 'ASSET',
  OBJECT: 'OBJECT',
  RESOURCE: 'RESOURCE',
};

export function normalizeScopeType(type) {
  return SCOPE_TYPE_MAP[type] || type;
}

export async function listScopes(tenantId, { productId, scopeType, limit, offset }) {
  const params = [tenantId];
  let where = 'tenant_id = $1';

  if (productId) {
    params.push(productId);
    where += ` AND product_id = $${params.length}`;
  }
  if (scopeType) {
    params.push(normalizeScopeType(scopeType));
    where += ` AND scope_type = $${params.length}`;
  }

  params.push(limit, offset);

  const result = await query(
    `SELECT id, tenant_id, name, description, scope_type, product_id, resource_id, object_type, conditions, created_at, updated_at,
            COUNT(*) OVER()::int AS total_count
     FROM ${SCHEMA}.authorization_scopes
     WHERE ${where}
     ORDER BY name ASC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  return result.rows;
}

export async function findById(tenantId, scopeId) {
  const result = await query(
    `SELECT id, tenant_id, name, description, scope_type, product_id, resource_id, object_type, conditions, created_at, updated_at
     FROM ${SCHEMA}.authorization_scopes
     WHERE id = $1 AND tenant_id = $2`,
    [scopeId, tenantId]
  );
  return result.rows[0] || null;
}

export async function createScope(tenantId, data) {
  const result = await query(
    `INSERT INTO ${SCHEMA}.authorization_scopes (
      tenant_id, name, description, scope_type, product_id, resource_id, object_type, conditions
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
    RETURNING id, tenant_id, name, description, scope_type, product_id, resource_id, object_type, conditions, created_at`,
    [
      tenantId,
      data.name,
      data.description || null,
      normalizeScopeType(data.scopeType),
      data.productId || null,
      data.resourceId || null,
      data.objectType || null,
      JSON.stringify(data.conditions || {}),
    ],
    { isWrite: true }
  );
  return result.rows[0];
}

export async function updateScope(tenantId, scopeId, data) {
  const result = await query(
    `UPDATE ${SCHEMA}.authorization_scopes
     SET name = COALESCE($3, name),
         description = COALESCE($4, description),
         scope_type = COALESCE($5, scope_type),
         conditions = COALESCE($6::jsonb, conditions),
         updated_at = now()
     WHERE id = $1 AND tenant_id = $2
     RETURNING id, tenant_id, name, description, scope_type, conditions, updated_at`,
    [
      scopeId,
      tenantId,
      data.name,
      data.description,
      data.scopeType ? normalizeScopeType(data.scopeType) : null,
      data.conditions ? JSON.stringify(data.conditions) : null,
    ],
    { isWrite: true }
  );
  return result.rows[0] || null;
}

export async function deleteScope(tenantId, scopeId) {
  const result = await query(
    `DELETE FROM ${SCHEMA}.authorization_scopes WHERE id = $1 AND tenant_id = $2 RETURNING id`,
    [scopeId, tenantId],
    { isWrite: true }
  );
  return result.rows[0] || null;
}

export async function setRoleScopes(tenantId, scopeId, roleIds) {
  for (const roleId of roleIds) {
    await query(
      `INSERT INTO ${SCHEMA}.role_scopes (tenant_id, role_id, scope_id)
       VALUES ($1, $2, $3)
       ON CONFLICT (role_id, scope_id) DO NOTHING`,
      [tenantId, roleId, scopeId],
      { isWrite: true }
    );
  }
}

export async function getAssignedRoles(tenantId, scopeId) {
  const result = await query(
    `SELECT r.id, r.name
     FROM ${SCHEMA}.role_scopes rs
     INNER JOIN ${SCHEMA}.roles r ON r.id = rs.role_id
     WHERE rs.scope_id = $1 AND rs.tenant_id = $2`,
    [scopeId, tenantId]
  );
  return result.rows;
}
