module.exports = {
  CREATE: `
    INSERT INTO refresh_tokens (session_id, user_id, tenant_id, token_hash, expires_at)
    VALUES ($1, $2, $3, $4, $5)
    RETURNING *
  `,
  FIND_BY_HASH: `
    SELECT rt.*
    FROM refresh_tokens rt
    WHERE rt.token_hash = $1
      AND rt.is_used = false
      AND rt.expires_at > now()
  `,
  MARK_USED: `
    UPDATE refresh_tokens
    SET is_used = true,
        used_at = now(),
        replaced_by = $2
    WHERE id = $1
  `,
};
