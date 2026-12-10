import { query } from '../database/pool.js';
import { env } from '../config/env.js';

const SCHEMA = env.pgSchema;

export async function findEnabledByRealm(realm) {
  const result = await query(
    `SELECT id, tenant_id, name, config
     FROM ${SCHEMA}.auth_providers
     WHERE provider_type = 'oidc'
       AND is_enabled = true
       AND deleted_at IS NULL
       AND config->>'realm' = $1`,
    [realm]
  );
  return result.rows;
}

export async function findByProviderSubject(providerId, externalSubject) {
  const result = await query(
    `SELECT id, user_id, provider_id, external_subject
     FROM ${SCHEMA}.external_identities
     WHERE provider_id = $1
       AND provider_type = 'oidc'
       AND external_subject = $2
       AND deleted_at IS NULL`,
    [providerId, externalSubject]
  );
  return result.rows[0] || null;
}

export async function upsertOidcIdentity({
  userId,
  providerId,
  externalSubject,
  externalUsername,
  externalEmail,
}) {
  const result = await query(
    `INSERT INTO ${SCHEMA}.external_identities (
       user_id, provider_id, provider_type, external_subject,
       external_username, external_email, external_status, last_synced_at
     ) VALUES ($1, $2, 'oidc', $3, $4, $5, 'active', now())
     ON CONFLICT (provider_type, provider_id, external_subject)
     DO UPDATE SET
       user_id = EXCLUDED.user_id,
       external_username = EXCLUDED.external_username,
       external_email = EXCLUDED.external_email,
       external_status = 'active',
       last_synced_at = now(),
       updated_at = now(),
       deleted_at = NULL
     RETURNING id, user_id`,
    [userId, providerId, externalSubject, externalUsername || null, externalEmail || null],
    { isWrite: true }
  );
  return result.rows[0];
}

export async function findProductIdByCode(code) {
  const result = await query(
    `SELECT id FROM ${SCHEMA}.products WHERE code = $1 AND is_enabled = true`,
    [code]
  );
  return result.rows[0]?.id || null;
}

export async function listEnabledPermissionIds(productId) {
  const result = await query(
    `SELECT id FROM ${SCHEMA}.permissions
     WHERE product_id = $1 AND is_enabled = true AND permission_key LIKE 'tbiam.%'`,
    [productId]
  );
  return result.rows.map((row) => row.id);
}

/** Add catalog permissions. Leaves any permission an admin already attached. */
export async function attachPermissions(roleId, permissionIds) {
  for (const permissionId of permissionIds) {
    await query(
      `INSERT INTO ${SCHEMA}.role_permissions (role_id, permission_id)
       VALUES ($1, $2)
       ON CONFLICT DO NOTHING`,
      [roleId, permissionId],
      { isWrite: true }
    );
  }
}
