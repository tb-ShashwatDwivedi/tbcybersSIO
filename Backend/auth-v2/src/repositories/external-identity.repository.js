import { query } from '../database/pool.js';
import { env } from '../config/env.js';

const SCHEMA = env.pgSchema;

export async function findByProviderSubject(providerId, externalSubject) {
  const result = await query(
    `SELECT id, user_id, provider_id, provider_type, external_subject, external_username,
            external_email, external_dn, external_status, external_groups, external_attributes,
            last_synced_at, deleted_at
     FROM ${SCHEMA}.external_identities
     WHERE provider_id = $1 AND provider_type = 'ldap' AND external_subject = $2
       AND deleted_at IS NULL`,
    [providerId, externalSubject]
  );
  return result.rows[0] || null;
}

/** Includes soft-deleted identities (LDAP sync revive). */
export async function findByProviderSubjectAny(providerId, externalSubject) {
  const result = await query(
    `SELECT id, user_id, provider_id, provider_type, external_subject, external_username,
            external_email, external_dn, external_status, external_groups, external_attributes,
            last_synced_at, deleted_at
     FROM ${SCHEMA}.external_identities
     WHERE provider_id = $1 AND provider_type = 'ldap' AND external_subject = $2`,
    [providerId, externalSubject]
  );
  return result.rows[0] || null;
}

/**
 * Soft-delete active identities for provider whose external_subject is not in the
 * set observed during this sync run.
 */
export async function softDeleteIdentitiesNotInSubjects(providerId, seenSubjects) {
  const subjects = Array.isArray(seenSubjects) ? seenSubjects : [];
  const result = await query(
    `UPDATE ${SCHEMA}.external_identities
     SET deleted_at = now(),
         external_status = 'removed',
         updated_at = now()
     WHERE provider_id = $1
       AND provider_type = 'ldap'
       AND deleted_at IS NULL
       AND (
         cardinality($2::text[]) = 0
         OR external_subject <> ALL ($2::text[])
       )
     RETURNING id, user_id`,
    [providerId, subjects],
    { isWrite: true }
  );
  return result.rows;
}

export async function softDeleteAllIdentitiesForProvider(providerId) {
  const result = await query(
    `UPDATE ${SCHEMA}.external_identities
     SET deleted_at = now(),
         external_status = 'removed',
         updated_at = now()
     WHERE provider_id = $1
       AND provider_type = 'ldap'
       AND deleted_at IS NULL
     RETURNING id, user_id`,
    [providerId],
    { isWrite: true }
  );
  return result.rows;
}

/** Count other active LDAP identities for a user (excluding one provider). */
export async function countOtherActiveLdapIdentities(userId, excludeProviderId) {
  const result = await query(
    `SELECT COUNT(*)::int AS n
     FROM ${SCHEMA}.external_identities
     WHERE user_id = $1
       AND provider_type = 'ldap'
       AND deleted_at IS NULL
       AND provider_id <> $2`,
    [userId, excludeProviderId]
  );
  return result.rows[0]?.n || 0;
}

export async function upsertLdapIdentity({
  userId,
  providerId,
  externalSubject,
  externalUsername,
  externalEmail,
  externalDn,
  externalStatus,
  externalGroups,
  externalAttributes,
}, client = null) {
  const q = client ? client.query.bind(client) : query;
  const result = await q(
    `INSERT INTO ${SCHEMA}.external_identities (
       user_id, provider_id, provider_type, external_subject,
       external_username, external_email, external_dn, external_status,
       external_groups, external_attributes, last_synced_at
     ) VALUES ($1, $2, 'ldap', $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, now())
     ON CONFLICT (provider_type, provider_id, external_subject)
     DO UPDATE SET
       user_id = EXCLUDED.user_id,
       external_username = EXCLUDED.external_username,
       external_email = EXCLUDED.external_email,
       external_dn = EXCLUDED.external_dn,
       external_status = EXCLUDED.external_status,
       external_groups = COALESCE(EXCLUDED.external_groups, ${SCHEMA}.external_identities.external_groups),
       external_attributes = COALESCE(EXCLUDED.external_attributes, ${SCHEMA}.external_identities.external_attributes),
       last_synced_at = now(),
       updated_at = now(),
       deleted_at = NULL
     RETURNING id, user_id, provider_id, external_subject, external_status`,
    [
      userId,
      providerId,
      externalSubject,
      externalUsername || null,
      externalEmail || null,
      externalDn || null,
      externalStatus || 'active',
      JSON.stringify(externalGroups ?? null),
      JSON.stringify(externalAttributes ?? null),
    ],
    client ? undefined : { isWrite: true }
  );
  return result.rows[0];
}

export async function markExternalStatus(identityId, status) {
  await query(
    `UPDATE ${SCHEMA}.external_identities
     SET external_status = $2, updated_at = now(), last_synced_at = now()
     WHERE id = $1`,
    [identityId, status],
    { isWrite: true }
  );
}
