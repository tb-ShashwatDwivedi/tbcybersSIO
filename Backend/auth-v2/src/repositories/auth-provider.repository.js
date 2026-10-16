import { query } from '../database/pool.js';
import { env } from '../config/env.js';

const SCHEMA = env.pgSchema;

export async function findByConfigKey(configKey) {
  const result = await query(
    `SELECT id, tenant_id, name, provider_type, config, config_key, is_enabled, created_at, updated_at
     FROM ${SCHEMA}.auth_providers
     WHERE config_key = $1 AND deleted_at IS NULL`,
    [configKey]
  );
  return result.rows[0] || null;
}

export async function findById(providerId) {
  const result = await query(
    `SELECT id, tenant_id, name, provider_type, config, config_key, is_enabled, created_at, updated_at
     FROM ${SCHEMA}.auth_providers
     WHERE id = $1 AND deleted_at IS NULL`,
    [providerId]
  );
  return result.rows[0] || null;
}

export async function findLdapByIdForTenant(tenantId, providerId) {
  const result = await query(
    `SELECT id, tenant_id, name, provider_type, config, config_key, is_enabled, created_at, updated_at
     FROM ${SCHEMA}.auth_providers
     WHERE id = $1 AND tenant_id = $2 AND provider_type = 'ldap' AND deleted_at IS NULL`,
    [providerId, tenantId]
  );
  return result.rows[0] || null;
}

export async function listLdapByTenant(tenantId) {
  const result = await query(
    `SELECT id, tenant_id, name, provider_type, config, config_key, is_enabled, created_at, updated_at
     FROM ${SCHEMA}.auth_providers
     WHERE tenant_id = $1 AND provider_type = 'ldap' AND deleted_at IS NULL
     ORDER BY name`,
    [tenantId]
  );
  return result.rows;
}

export async function listAllEnabledLdap() {
  const result = await query(
    `SELECT id, tenant_id, name, provider_type, config, config_key, is_enabled, created_at, updated_at
     FROM ${SCHEMA}.auth_providers
     WHERE provider_type = 'ldap' AND is_enabled = true AND deleted_at IS NULL
     ORDER BY name`
  );
  return result.rows;
}

/** Find any enabled provider that already claims one of the domains (optionally exclude id). */
export async function findLoginDomainConflicts(domains, excludeProviderId = null) {
  const result = await query(
    `SELECT id, tenant_id, config_key, config
     FROM ${SCHEMA}.auth_providers
     WHERE provider_type = 'ldap' AND deleted_at IS NULL
       AND ($1::uuid IS NULL OR id <> $1)`,
    [excludeProviderId]
  );
  const conflicts = [];
  const want = new Set(domains.map((d) => d.toLowerCase()));
  for (const row of result.rows) {
    const existing = row.config?.loginDomains || [];
    for (const d of existing) {
      if (want.has(String(d).toLowerCase())) {
        conflicts.push({ domain: d, providerId: row.id, configKey: row.config_key, tenantId: row.tenant_id });
      }
    }
  }
  return conflicts;
}

export async function createLdapProvider({ tenantId, name, configKey, config, isEnabled }) {
  const result = await query(
    `INSERT INTO ${SCHEMA}.auth_providers
       (tenant_id, name, provider_type, config, is_enabled, config_key)
     VALUES ($1, $2, 'ldap', $3::jsonb, $4, $5)
     RETURNING id, tenant_id, name, provider_type, config, config_key, is_enabled, created_at, updated_at`,
    [tenantId, name, JSON.stringify(config), isEnabled !== false, configKey],
    { isWrite: true }
  );
  return result.rows[0];
}

export async function updateLdapProvider(tenantId, providerId, { name, config, isEnabled }) {
  const result = await query(
    `UPDATE ${SCHEMA}.auth_providers
     SET name = COALESCE($3, name),
         config = COALESCE($4::jsonb, config),
         is_enabled = COALESCE($5, is_enabled),
         updated_at = now()
     WHERE id = $1 AND tenant_id = $2 AND provider_type = 'ldap' AND deleted_at IS NULL
     RETURNING id, tenant_id, name, provider_type, config, config_key, is_enabled, created_at, updated_at`,
    [
      providerId,
      tenantId,
      name ?? null,
      config != null ? JSON.stringify(config) : null,
      isEnabled ?? null,
    ],
    { isWrite: true }
  );
  return result.rows[0] || null;
}

export async function softDeleteLdapProvider(tenantId, providerId) {
  const result = await query(
    `UPDATE ${SCHEMA}.auth_providers
     SET deleted_at = now(), is_enabled = false, updated_at = now()
     WHERE id = $1 AND tenant_id = $2 AND provider_type = 'ldap' AND deleted_at IS NULL
     RETURNING id`,
    [providerId, tenantId],
    { isWrite: true }
  );
  return result.rows[0] || null;
}
