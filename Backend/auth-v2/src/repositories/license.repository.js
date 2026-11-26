import { query } from '../database/pool.js';
import { env } from '../config/env.js';

const SCHEMA = env.pgSchema;

const ACTIVE_PLATFORM_STATUSES = ['active', 'validated'];
const ACTIVE_PRODUCT_STATUSES = ['active', 'validated'];

export async function listProducts() {
  const res = await query(
    `SELECT id, code, name, description, legacy_product_id, is_enabled
     FROM ${SCHEMA}.products
     WHERE legacy_product_id IS NOT NULL
     ORDER BY legacy_product_id ASC`
  );
  return res.rows;
}

export async function findProductByLegacyId(legacyProductId) {
  const res = await query(
    `SELECT id, code, name, legacy_product_id FROM ${SCHEMA}.products WHERE legacy_product_id = $1 LIMIT 1`,
    [legacyProductId]
  );
  return res.rows[0] || null;
}

export async function findProductById(productId) {
  const res = await query(
    `SELECT id, code, name, legacy_product_id FROM ${SCHEMA}.products WHERE id = $1 LIMIT 1`,
    [productId]
  );
  return res.rows[0] || null;
}

export async function getLatestPlatformLicense(tenantId) {
  const res = await query(
    `SELECT * FROM ${SCHEMA}.platform_licenses
     WHERE tenant_id = $1
     ORDER BY updated_at DESC, created_at DESC
     LIMIT 1`,
    [tenantId]
  );
  return res.rows[0] || null;
}

/** Active users who hold an admin seat. Stored current_admins can drift below zero. */
export async function countActiveAdminSeatUsers(tenantId) {
  const res = await query(
    `SELECT COUNT(DISTINCT u.id)::int AS cnt
     FROM ${SCHEMA}.users u
     INNER JOIN ${SCHEMA}.user_roles ur ON ur.user_id = u.id
     INNER JOIN ${SCHEMA}.roles r ON r.id = ur.role_id AND r.tenant_id = u.tenant_id AND r.deleted_at IS NULL
     WHERE u.tenant_id = $1
       AND u.deleted_at IS NULL
       AND u.status = 'active'
       AND (
         r.name IN ('SUPER_ADMIN', 'TENANT_ADMIN')
         OR EXISTS (
           SELECT 1
           FROM ${SCHEMA}.role_permissions rp
           INNER JOIN ${SCHEMA}.permissions p ON p.id = rp.permission_id
           WHERE rp.role_id = r.id
             AND lower(coalesce(p.license_bucket, '')) = 'admin'
         )
       )`,
    [tenantId]
  );
  return Number(res.rows[0]?.cnt ?? 0);
}

export async function getActivePlatformLicense(tenantId) {
  const res = await query(
    `SELECT * FROM ${SCHEMA}.platform_licenses
     WHERE tenant_id = $1 AND status IN ('active', 'validated')
     ORDER BY updated_at DESC
     LIMIT 1`,
    [tenantId]
  );
  return res.rows[0] || null;
}

export async function lockActivePlatformLicense(tenantId, client) {
  const runner = client ? client.query.bind(client) : query;
  const res = await runner(
    `SELECT * FROM ${SCHEMA}.platform_licenses
     WHERE tenant_id = $1
       AND status IN ('active', 'validated')
     ORDER BY updated_at DESC
     LIMIT 1
     FOR UPDATE`,
    [tenantId],
    client ? undefined : { isWrite: true }
  );
  return res.rows[0] || null;
}

export async function upsertPlatformLicense(tenantId, row, client = null) {
  const runner = client ? client.query.bind(client) : query;
  const writeOpts = client ? undefined : { isWrite: true };
  const res = await runner(
    `INSERT INTO ${SCHEMA}.platform_licenses (
       tenant_id, license_key, start_date, end_date, grace_days,
       max_users, current_users, max_assets, current_assets,
       max_admins, current_admins, status, enforcement_mode, metadata, updated_at
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb, now())
     ON CONFLICT (tenant_id, license_key) DO UPDATE SET
       start_date = EXCLUDED.start_date,
       end_date = EXCLUDED.end_date,
       grace_days = EXCLUDED.grace_days,
       max_users = EXCLUDED.max_users,
       current_users = EXCLUDED.current_users,
       max_assets = EXCLUDED.max_assets,
       current_assets = EXCLUDED.current_assets,
       max_admins = EXCLUDED.max_admins,
       current_admins = EXCLUDED.current_admins,
       status = EXCLUDED.status,
       enforcement_mode = EXCLUDED.enforcement_mode,
       metadata = EXCLUDED.metadata,
       renewal_count = ${SCHEMA}.platform_licenses.renewal_count + 1,
       updated_at = now()
     RETURNING *`,
    [
      tenantId,
      row.license_key,
      row.start_date,
      row.end_date,
      row.grace_days ?? 7,
      row.max_users,
      row.current_users ?? 0,
      row.max_assets,
      row.current_assets ?? 0,
      row.max_admins ?? 0,
      row.current_admins ?? 0,
      row.status ?? 'active',
      row.enforcement_mode ?? 'hard',
      JSON.stringify(row.metadata ?? {}),
    ],
    writeOpts
  );
  return res.rows[0];
}

export async function listProductLicenses(tenantId) {
  const res = await query(
    `SELECT pl.*, p.code AS product_code, p.name AS product_name, p.legacy_product_id
     FROM ${SCHEMA}.product_licenses pl
     INNER JOIN ${SCHEMA}.products p ON p.id = pl.product_id
     WHERE pl.tenant_id = $1
     ORDER BY pl.updated_at DESC`,
    [tenantId]
  );
  return res.rows;
}

export async function getProductLicenseById(tenantId, licenseId) {
  const res = await query(
    `SELECT pl.*, p.code AS product_code, p.name AS product_name, p.legacy_product_id
     FROM ${SCHEMA}.product_licenses pl
     INNER JOIN ${SCHEMA}.products p ON p.id = pl.product_id
     WHERE pl.tenant_id = $1 AND pl.id = $2`,
    [tenantId, licenseId]
  );
  return res.rows[0] || null;
}

export async function insertProductLicense(tenantId, row, client = null) {
  const runner = client ? client.query.bind(client) : query;
  const writeOpts = client ? undefined : { isWrite: true };
  const res = await runner(
    `INSERT INTO ${SCHEMA}.product_licenses (
       tenant_id, product_id, license_key, start_date, end_date, grace_days,
       status, enforcement_mode, eps_value, storage_value, max_assets, metadata,
       support_start_date, support_end_date, domain_name
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13,$14,$15)
     RETURNING *`,
    [
      tenantId,
      row.product_id,
      row.license_key,
      row.start_date,
      row.end_date,
      row.grace_days ?? 7,
      row.status,
      row.enforcement_mode ?? 'hard',
      row.eps_value ?? 0,
      row.storage_value ?? 0,
      row.max_assets ?? 0,
      JSON.stringify(row.metadata ?? {}),
      row.support_start_date ?? null,
      row.support_end_date ?? null,
      row.domain_name ?? null,
    ],
    writeOpts
  );
  return res.rows[0];
}

export async function updateProductLicense(tenantId, licenseId, sqlSet, values, client = null) {
  const runner = client ? client.query.bind(client) : query;
  const writeOpts = client ? undefined : { isWrite: true };
  const res = await runner(
    `UPDATE ${SCHEMA}.product_licenses SET ${sqlSet}, updated_at = now()
     WHERE tenant_id = $${values.length + 1} AND id = $${values.length + 2}
     RETURNING *`,
    [...values, tenantId, licenseId],
    writeOpts
  );
  return res.rows[0] || null;
}

export async function getActiveProductLicenseByLegacyId(tenantId, legacyProductId) {
  const res = await query(
    `SELECT pl.*, p.code AS product_code, p.name AS product_name, p.legacy_product_id
     FROM ${SCHEMA}.product_licenses pl
     INNER JOIN ${SCHEMA}.products p ON p.id = pl.product_id
     WHERE pl.tenant_id = $1
       AND p.legacy_product_id = $2
       AND pl.status IN ('active', 'validated')
     ORDER BY pl.updated_at DESC
     LIMIT 1`,
    [tenantId, legacyProductId]
  );
  return res.rows[0] || null;
}

export async function incrementPlatformUsage(tenantId, licenseId, { adminDelta = 0, userDelta = 0 }, client) {
  await client.query(
    `UPDATE ${SCHEMA}.platform_licenses
     SET current_admins = GREATEST(0, current_admins + $3),
         current_users = GREATEST(0, current_users + $4),
         updated_at = now()
     WHERE tenant_id = $1 AND id = $2`,
    [tenantId, licenseId, adminDelta, userDelta]
  );
}

export async function insertLicenseAudit(entry, client = null) {
  const runner = client ? client.query.bind(client) : query;
  const writeOpts = client ? undefined : { isWrite: true };
  await runner(
    `INSERT INTO ${SCHEMA}.license_audit_log (
       tenant_id, product_license_id, product_id, action, performed_by, username, details, ip_address
     ) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8)`,
    [
      entry.tenantId,
      entry.productLicenseId ?? null,
      entry.productId ?? null,
      entry.action,
      entry.performedBy ?? null,
      entry.username ?? null,
      JSON.stringify(entry.details ?? {}),
      entry.ipAddress ?? null,
    ],
    writeOpts
  );
}

export async function listLicenseAudit(tenantId, { limit, offset }) {
  const res = await query(
    `SELECT * FROM ${SCHEMA}.license_audit_log
     WHERE tenant_id = $1
     ORDER BY created_at DESC
     LIMIT $2 OFFSET $3`,
    [tenantId, limit, offset]
  );
  return res.rows;
}

export async function getActiveProductLicenseByCode(tenantId, productCode) {
  const res = await query(
    `SELECT pl.*, p.code AS product_code, p.name AS product_name, p.legacy_product_id
     FROM ${SCHEMA}.product_licenses pl
     INNER JOIN ${SCHEMA}.products p ON p.id = pl.product_id
     WHERE pl.tenant_id = $1 AND lower(p.code) = lower($2)
       AND pl.status IN ('active', 'validated')
     ORDER BY pl.updated_at DESC
     LIMIT 1`,
    [tenantId, productCode]
  );
  return res.rows[0] || null;
}

export { ACTIVE_PLATFORM_STATUSES, ACTIVE_PRODUCT_STATUSES };
