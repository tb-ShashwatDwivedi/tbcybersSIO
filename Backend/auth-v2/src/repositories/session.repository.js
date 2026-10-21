import { query } from '../database/pool.js';
import { env } from '../config/env.js';

const SCHEMA = env.pgSchema;

export async function createSession(data, client = null) {
  const q = client ? client.query.bind(client) : query;
  const result = await q(
    `INSERT INTO ${SCHEMA}.user_sessions (
      user_id, tenant_id, jwt_id, status, auth_provider_type,
      ip_address, user_agent, mfa_verified, expires_at, last_activity_at
    ) VALUES ($1, $2, $3, 'active', $4, $5, $6, $7, $8, now())
    RETURNING id, user_id, tenant_id, jwt_id, expires_at, last_activity_at`,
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
    `SELECT id, user_id, tenant_id, status, expires_at, last_activity_at
     FROM ${SCHEMA}.user_sessions
     WHERE jwt_id = $1`,
    [jwtId]
  );
  return result.rows[0] || null;
}

export async function findSessionById(sessionId) {
  const result = await query(
    `SELECT id, user_id, tenant_id, status, expires_at, last_activity_at, jwt_id
     FROM ${SCHEMA}.user_sessions
     WHERE id = $1`,
    [sessionId]
  );
  return result.rows[0] || null;
}

export async function touchSessionActivity(sessionId, client = null) {
  const q = client ? client.query.bind(client) : query;
  await q(
    `UPDATE ${SCHEMA}.user_sessions
     SET last_activity_at = now(), updated_at = now()
     WHERE id = $1 AND status = 'active'`,
    [sessionId],
    client ? undefined : { isWrite: true }
  );
}

export async function updateSessionJwt(sessionId, { jwtId, expiresAt }, client = null) {
  const q = client ? client.query.bind(client) : query;
  const result = await q(
    `UPDATE ${SCHEMA}.user_sessions
     SET jwt_id = $2, expires_at = $3, last_activity_at = now(), updated_at = now()
     WHERE id = $1 AND status = 'active'
     RETURNING id, user_id, tenant_id, jwt_id, expires_at, last_activity_at`,
    [sessionId, jwtId, expiresAt],
    client ? undefined : { isWrite: true }
  );
  return result.rows[0] || null;
}

export async function countActiveSessionsForUser(userId, client = null) {
  const q = client ? client.query.bind(client) : query;
  const result = await q(
    `SELECT COUNT(*)::int AS count
     FROM ${SCHEMA}.user_sessions
     WHERE user_id = $1 AND status = 'active' AND expires_at > now()`,
    [userId]
  );
  return result.rows[0]?.count ?? 0;
}

/** Revoke oldest active sessions so a new login stays within maxAllowed. */
export async function enforceMaxConcurrentSessions(userId, maxAllowed, client = null) {
  if (maxAllowed < 1) return;
  const q = client ? client.query.bind(client) : query;
  const count = await countActiveSessionsForUser(userId, client);
  const excess = count - maxAllowed + 1;
  if (excess <= 0) return;

  await q(
    `UPDATE ${SCHEMA}.user_sessions s
     SET status = 'revoked', revoked_at = now(), revoked_reason = 'max_concurrent_sessions', updated_at = now()
     WHERE s.id IN (
       SELECT id FROM ${SCHEMA}.user_sessions
       WHERE user_id = $1 AND status = 'active' AND expires_at > now()
       ORDER BY last_activity_at ASC NULLS FIRST, created_at ASC
       LIMIT $2
     )`,
    [userId, excess],
    client ? undefined : { isWrite: true }
  );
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
