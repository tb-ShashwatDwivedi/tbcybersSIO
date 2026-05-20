const { query } = require('../database/db');

/**
 * True when this session row exists, is active, not expired, and is the latest
 * session for the user (single-active-session / Netflix-style).
 */
async function isAccessTokenSessionValid(userId, sessionId, jwtId) {
  const result = await query(
    `SELECT 1
     FROM user_sessions s
     WHERE s.user_id = $1::uuid
       AND s.session_id = $2::uuid
       AND s.jwt_id = $3::uuid
       AND s.is_active = true
       AND s.revoked = false
       AND (s.expires_at IS NULL OR s.expires_at > CURRENT_TIMESTAMP)
       AND s.session_id = (
         SELECT s2.session_id
         FROM user_sessions s2
         WHERE s2.user_id = $1::uuid
         ORDER BY s2.created_at DESC, s2.session_id DESC
         LIMIT 1
       )
     LIMIT 1`,
    [userId, sessionId, jwtId]
  );
  return result.rowCount > 0;
}

async function isRefreshTokenSessionValid(userId, sessionId, jwtId) {
  return isAccessTokenSessionValid(userId, sessionId, jwtId);
}

/** Update last_seen after a successful authenticated request. */
async function touchUserSession(userId, sessionId) {
  await query(
    `UPDATE user_sessions
     SET last_seen = CURRENT_TIMESTAMP
     WHERE user_id = $1::uuid
       AND session_id = $2::uuid
       AND is_active = true
       AND revoked = false`,
    [userId, sessionId],
    { isWrite: true }
  );
}

/**
 * Revoke sessions past expires_at (housekeeping; optional cron).
 */
async function revokeExpiredSessions() {
  const result = await query(
    `UPDATE user_sessions
     SET is_active = false,
         revoked = true,
         last_seen = CURRENT_TIMESTAMP
     WHERE is_active = true
       AND expires_at IS NOT NULL
       AND expires_at <= CURRENT_TIMESTAMP`,
    [],
    { isWrite: true }
  );
  return result.rowCount;
}

module.exports = {
  isAccessTokenSessionValid,
  isRefreshTokenSessionValid,
  touchUserSession,
  revokeExpiredSessions
};
