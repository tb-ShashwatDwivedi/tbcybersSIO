import { query } from '../database/pool.js';
import { env } from '../config/env.js';

const SCHEMA = env.pgSchema;

export async function createSession(data, client = null) {
  const q = client ? client.query.bind(client) : query;
  const result = await q(
    `INSERT INTO ${SCHEMA}.user_sessions (
      user_id, tenant_id, jwt_id, status, auth_provider_type,
      ip_address, user_agent, mfa_verified, expires_at
    ) VALUES ($1, $2, $3, 'active', $4, $5, $6, $7, $8)
    RETURNING id, user_id, tenant_id, jwt_id, expires_at`,
    [
      data.userId,
      data.tenantId,
      data.jwtId,
      data.authProviderType || 'local',
      data.ipAddress || null,
      data.userAgent || null,
      data.mfaVerified || false,
      data.expiresAt,
    ],
    client ? undefined : { isWrite: true }
  );
  return result.rows[0];
}

export async function revokeSession(sessionId, reason, client = null) {
  const q = client ? client.query.bind(client) : query;
  await q(
    `UPDATE ${SCHEMA}.user_sessions
     SET status = 'revoked', revoked_at = now(), revoked_reason = $2, updated_at = now()
     WHERE id = $1`,
    [sessionId, reason],
    client ? undefined : { isWrite: true }
  );
}

export async function findSessionByJwtId(jwtId) {
  const result = await query(
    `SELECT id, user_id, tenant_id, status, expires_at
     FROM ${SCHEMA}.user_sessions
     WHERE jwt_id = $1`,
    [jwtId]
  );
  return result.rows[0] || null;
}

export async function revokeAllActiveSessionsForUser(userId, reason) {
  await query(
    `UPDATE ${SCHEMA}.user_sessions
     SET status = 'revoked', revoked_at = now(), revoked_reason = $2, updated_at = now()
     WHERE user_id = $1 AND status = 'active'`,
    [userId, reason],
    { isWrite: true }
  );
}
