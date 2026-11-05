module.exports = {
  CREATE: `
    INSERT INTO user_sessions (
      user_id, tenant_id, jwt_id, status, auth_provider_type,
      ip_address, user_agent, expires_at
    )
    VALUES ($1, $2, $3, 'active', $4, $5, $6, $7)
    RETURNING *
  `,
  FIND_BY_JTI: `
    SELECT s.*
    FROM user_sessions s
    WHERE s.jwt_id = $1
      AND s.status = 'active'
      AND s.expires_at > now()
  `,
  REVOKE: `
    UPDATE user_sessions
    SET status = 'revoked',
        revoked_at = now(),
        revoked_reason = $2,
        updated_at = now()
    WHERE id = $1
    RETURNING *
  `,
};
