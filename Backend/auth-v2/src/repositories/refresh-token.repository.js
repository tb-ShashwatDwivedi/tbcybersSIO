import { query } from '../database/pool.js';
import { env } from '../config/env.js';

const SCHEMA = env.pgSchema;

export async function createRefreshToken(data, client = null) {
  const q = client ? client.query.bind(client) : query;
  const result = await q(
    `INSERT INTO ${SCHEMA}.refresh_tokens (
      session_id, user_id, tenant_id, token_hash, expires_at
    ) VALUES ($1, $2, $3, $4, $5)
    RETURNING id`,
    [data.sessionId, data.userId, data.tenantId, data.tokenHash, data.expiresAt],
    client ? undefined : { isWrite: true }
  );
  return result.rows[0];
}

export async function findByTokenHash(tokenHash) {
  const result = await query(
    `SELECT id, session_id, user_id, tenant_id, is_used, expires_at
     FROM ${SCHEMA}.refresh_tokens
     WHERE token_hash = $1`,
    [tokenHash]
  );
  return result.rows[0] || null;
}

export async function markUsed(tokenId, replacedBy, client = null) {
  const q = client ? client.query.bind(client) : query;
  await q(
    `UPDATE ${SCHEMA}.refresh_tokens
     SET is_used = true, used_at = now(), replaced_by = $2
     WHERE id = $1`,
    [tokenId, replacedBy],
    client ? undefined : { isWrite: true }
  );
}
