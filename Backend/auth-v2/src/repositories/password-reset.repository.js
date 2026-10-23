import { query } from '../database/pool.js';
import { env } from '../config/env.js';

const SCHEMA = env.pgSchema;

export async function createToken(userId, tokenHash, expiresAt) {
  await query(
    `UPDATE ${SCHEMA}.password_reset_tokens
     SET used_at = now()
     WHERE user_id = $1 AND used_at IS NULL`,
    [userId],
    { isWrite: true }
  );
  const result = await query(
    `INSERT INTO ${SCHEMA}.password_reset_tokens (user_id, token_hash, expires_at)
     VALUES ($1, $2, $3)
     RETURNING id`,
    [userId, tokenHash, expiresAt],
    { isWrite: true }
  );
  return result.rows[0];
}

export async function findValidByTokenHash(tokenHash) {
  const result = await query(
    `SELECT id, user_id, token_hash, expires_at, used_at
     FROM ${SCHEMA}.password_reset_tokens
     WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
     ORDER BY created_at DESC
     LIMIT 1`,
    [tokenHash]
  );
  return result.rows[0] || null;
}

export async function markUsed(id) {
  await query(
    `UPDATE ${SCHEMA}.password_reset_tokens SET used_at = now() WHERE id = $1`,
    [id],
    { isWrite: true }
  );
}
