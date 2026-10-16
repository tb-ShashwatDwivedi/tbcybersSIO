import { query } from '../database/pool.js';
import { env } from '../config/env.js';

const SCHEMA = env.pgSchema;

/**
 * One row per user for email_otp (upsert). Rotates hash, expiry, resets attempts.
 */
export async function upsertEmailOtpChallenge({ userId, otpHash, expiresAt }, client = null) {
  const q = client ? client.query.bind(client) : query;
  const result = await q(
    `INSERT INTO ${SCHEMA}.mfa_challenges (user_id, challenge_type, otp_hash, expires_at, attempt_count, consumed_at)
     VALUES ($1, 'email_otp', $2, $3, 0, NULL)
     ON CONFLICT (user_id) WHERE (challenge_type = 'email_otp')
     DO UPDATE SET
       otp_hash = EXCLUDED.otp_hash,
       expires_at = EXCLUDED.expires_at,
       attempt_count = 0,
       consumed_at = NULL
     RETURNING id, user_id, challenge_type, expires_at, created_at`,
    [userId, otpHash, expiresAt],
    client ? undefined : { isWrite: true }
  );
  return result.rows[0];
}

export async function findActiveChallenge(challengeId, userId) {
  const result = await query(
    `SELECT id, user_id, challenge_type, otp_hash, attempt_count, expires_at, consumed_at
     FROM ${SCHEMA}.mfa_challenges
     WHERE id = $1 AND user_id = $2 AND challenge_type = 'email_otp'
       AND consumed_at IS NULL AND expires_at > now()`,
    [challengeId, userId]
  );
  return result.rows[0] || null;
}

export async function consumeChallenge(challengeId, client = null) {
  const q = client ? client.query.bind(client) : query;
  await q(
    `UPDATE ${SCHEMA}.mfa_challenges
     SET consumed_at = now()
     WHERE id = $1 AND consumed_at IS NULL`,
    [challengeId],
    client ? undefined : { isWrite: true }
  );
}

export async function incrementChallengeAttempts(challengeId) {
  await query(
    `UPDATE ${SCHEMA}.mfa_challenges
     SET attempt_count = attempt_count + 1
     WHERE id = $1`,
    [challengeId],
    { isWrite: true }
  );
}
