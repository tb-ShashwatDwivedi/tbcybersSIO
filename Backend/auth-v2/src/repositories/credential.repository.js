import { query } from '../database/pool.js';
import { env } from '../config/env.js';

const SCHEMA = env.pgSchema;

export async function findByUserId(userId) {
  const result = await query(
    `SELECT user_id, password_hash, failed_login_attempts, locked_until, must_change_password
     FROM ${SCHEMA}.user_credentials
     WHERE user_id = $1`,
    [userId]
  );
  return result.rows[0] || null;
}

export async function createCredential(userId, passwordHash, client = null) {
  const q = client ? client.query.bind(client) : query;
  await q(
    `INSERT INTO ${SCHEMA}.user_credentials (user_id, password_hash)
     VALUES ($1, $2)`,
    [userId, passwordHash],
    client ? undefined : { isWrite: true }
  );
}

export async function updatePassword(userId, passwordHash, client = null) {
  const q = client ? client.query.bind(client) : query;
  await q(
    `UPDATE ${SCHEMA}.user_credentials
     SET password_hash = $2, password_changed_at = now(), updated_at = now()
     WHERE user_id = $1`,
    [userId, passwordHash],
    client ? undefined : { isWrite: true }
  );
}

export async function recordFailedLogin(userId) {
  await query(
    `UPDATE ${SCHEMA}.user_credentials
     SET failed_login_attempts = failed_login_attempts + 1,
         locked_until = CASE WHEN failed_login_attempts + 1 >= 5 THEN now() + interval '15 minutes' ELSE locked_until END,
         updated_at = now()
     WHERE user_id = $1`,
    [userId],
    { isWrite: true }
  );
}

export async function resetFailedLogins(userId, client = null) {
  const q = client ? client.query.bind(client) : query;
  await q(
    `UPDATE ${SCHEMA}.user_credentials
     SET failed_login_attempts = 0, locked_until = NULL, updated_at = now()
     WHERE user_id = $1`,
    [userId],
    client ? undefined : { isWrite: true }
  );
}
