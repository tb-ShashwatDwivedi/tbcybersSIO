import { query } from '../database/pool.js';
import { env } from '../config/env.js';

const SCHEMA = env.pgSchema;

const permissionSelect = `
  SELECT p.id, p.permission_key, p.description, p.is_enabled, p.created_at, p.updated_at,
         prod.id AS product_id, prod.code AS product_code, prod.name AS product_name,
         res.id AS resource_id, res.code AS resource_code, res.name AS resource_name,
         act.id AS action_id, act.code AS action_code
  FROM ${SCHEMA}.permissions p
  INNER JOIN ${SCHEMA}.products prod ON prod.id = p.product_id
  INNER JOIN ${SCHEMA}.resources res ON res.id = p.resource_id
  INNER JOIN ${SCHEMA}.actions act ON act.id = p.action_id`;

export async function findById(permissionId) {
  const result = await query(`${permissionSelect} WHERE p.id = $1`, [permissionId]);
  return result.rows[0] || null;
}

export async function findByKey(permissionKey) {
  const result = await query(`${permissionSelect} WHERE p.permission_key = $1`, [permissionKey]);
  return result.rows[0] || null;
}

export async function listActions() {
  const result = await query(
    `SELECT code, description FROM ${SCHEMA}.actions ORDER BY code ASC`
  );
  return result.rows;
}

export async function listProducts() {
  const result = await query(
    `SELECT id, code, name FROM ${SCHEMA}.products WHERE is_enabled = true ORDER BY name ASC`
  );
  return result.rows;
}

export async function upsertResource(productId, code, name) {
  await query(
    `INSERT INTO ${SCHEMA}.resources (product_id, code, name)
     VALUES ($1, $2, $3)
     ON CONFLICT (product_id, code) DO UPDATE SET name = EXCLUDED.name, updated_at = now()`,
    [productId, code, name],
    { isWrite: true }
  );
  const res = await query(
    `SELECT id FROM ${SCHEMA}.resources WHERE product_id = $1 AND code = $2`,
    [productId, code]
  );
  return res.rows[0].id;
}

export async function ensureAction(code) {
  await query(
    `INSERT INTO ${SCHEMA}.actions (code, description)
     VALUES ($1, $2)
     ON CONFLICT (code) DO NOTHING`,
    [code, code],
    { isWrite: true }
  );
  const res = await query(`SELECT id FROM ${SCHEMA}.actions WHERE code = $1`, [code]);
  return res.rows[0].id;
}

export async function createPermission({
  productId,
  resourceId,
  actionId,
  permissionKey,
  description,
}) {
  const result = await query(
    `INSERT INTO ${SCHEMA}.permissions (product_id, resource_id, action_id, permission_key, description)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [productId, resourceId, actionId, permissionKey, description || permissionKey],
    { isWrite: true }
  );
  return findById(result.rows[0].id);
}

export async function updatePermission(permissionId, { description, isEnabled }) {
  const result = await query(
    `UPDATE ${SCHEMA}.permissions
     SET description = COALESCE($2, description),
         is_enabled = COALESCE($3, is_enabled),
         updated_at = now()
     WHERE id = $1
     RETURNING id`,
    [
      permissionId,
      description !== undefined ? description : null,
      isEnabled !== undefined ? isEnabled : null,
    ],
    { isWrite: true }
  );
  if (!result.rows[0]) return null;
  return findById(permissionId);
}

export async function deletePermission(permissionId) {
  await query(
    `DELETE FROM ${SCHEMA}.role_permissions WHERE permission_id = $1`,
    [permissionId],
    { isWrite: true }
  );
  const result = await query(
    `DELETE FROM ${SCHEMA}.permissions WHERE id = $1 RETURNING id`,
    [permissionId],
    { isWrite: true }
  );
  return result.rows[0] || null;
}

export async function findProductByCode(code) {
  const result = await query(
    `SELECT id, code, name FROM ${SCHEMA}.products WHERE code = $1`,
    [code]
  );
  return result.rows[0] || null;
}

export async function findProductByCodeInsensitive(code) {
  const result = await query(
    `SELECT id, code, name FROM ${SCHEMA}.products WHERE lower(code) = lower($1)`,
    [String(code || '').trim()]
  );
  return result.rows[0] || null;
}

export async function findProductByName(name) {
  const result = await query(
    `SELECT id, code, name FROM ${SCHEMA}.products WHERE lower(name) = lower($1)`,
    [String(name || '').trim()]
  );
  return result.rows[0] || null;
}
