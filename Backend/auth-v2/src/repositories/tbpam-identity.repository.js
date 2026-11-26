import { query } from '../database/pool.js';
import { env } from '../config/env.js';

const SCHEMA = env.pgSchema;

export async function findByUserId(tenantId, userId) {
  const res = await query(
    `SELECT * FROM ${SCHEMA}.tbpam_identities
     WHERE tenant_id = $1 AND user_id = $2`,
    [tenantId, userId]
  );
  return res.rows[0] || null;
}

export async function upsertIdentity({
  tenantId,
  userId,
  pamUsername,
  syncStatus = 'pending',
  lastError = null,
  lastTokenAt = null,
  lastUpsertAt = null,
}, client = null) {
  const q = client ? client.query.bind(client) : query;
  const res = await q(
    `INSERT INTO ${SCHEMA}.tbpam_identities
       (tenant_id, user_id, pam_username, sync_status, last_error, last_token_at, last_upsert_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, now())
     ON CONFLICT (tenant_id, user_id) DO UPDATE SET
       pam_username = EXCLUDED.pam_username,
       sync_status = EXCLUDED.sync_status,
       last_error = EXCLUDED.last_error,
       last_token_at = COALESCE(EXCLUDED.last_token_at, ${SCHEMA}.tbpam_identities.last_token_at),
       last_upsert_at = COALESCE(EXCLUDED.last_upsert_at, ${SCHEMA}.tbpam_identities.last_upsert_at),
       updated_at = now()
     RETURNING *`,
    [tenantId, userId, pamUsername, syncStatus, lastError, lastTokenAt, lastUpsertAt]
  );
  return res.rows[0];
}

export async function countBySyncStatus(syncStatus) {
  const res = await query(
    `SELECT count(*)::int AS n FROM ${SCHEMA}.tbpam_identities WHERE sync_status = $1`,
    [syncStatus]
  );
  return res.rows[0]?.n ?? 0;
}

export async function countAllBySyncStatus() {
  const res = await query(
    `SELECT sync_status, count(*)::int AS n
     FROM ${SCHEMA}.tbpam_identities
     GROUP BY sync_status
     ORDER BY sync_status`
  );
  return res.rows;
}

/** Pending rows for backlog logs (no PII beyond pam_username). */
export async function listPendingIdentities(limit = 100) {
  const res = await query(
    `SELECT tenant_id, user_id, pam_username, sync_status, last_error, updated_at
     FROM ${SCHEMA}.tbpam_identities
     WHERE sync_status = 'pending'
     ORDER BY updated_at ASC
     LIMIT $1`,
    [limit]
  );
  return res.rows;
}

export async function patchIdentityStatus(tenantId, userId, fields, client = null) {
  const q = client ? client.query.bind(client) : query;
  const sets = ['updated_at = now()'];
  const vals = [tenantId, userId];
  let i = 3;
  for (const [key, col] of [
    ['syncStatus', 'sync_status'],
    ['lastError', 'last_error'],
    ['lastTokenAt', 'last_token_at'],
    ['lastUpsertAt', 'last_upsert_at'],
    ['pamUsername', 'pam_username'],
  ]) {
    if (fields[key] !== undefined) {
      sets.push(`${col} = $${i++}`);
      vals.push(fields[key]);
    }
  }
  const res = await q(
    `UPDATE ${SCHEMA}.tbpam_identities SET ${sets.join(', ')}
     WHERE tenant_id = $1 AND user_id = $2
     RETURNING *`,
    vals
  );
  return res.rows[0] || null;
}
