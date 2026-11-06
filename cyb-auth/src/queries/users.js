module.exports = {
  FIND_BY_ID: `
    SELECT u.*
    FROM users u
    WHERE u.id = $1
      AND u.tenant_id = $2
      AND u.deleted_at IS NULL
  `,
  FIND_BY_EMAIL: `
    SELECT u.*, c.password_hash, c.failed_login_attempts, c.locked_until
    FROM users u
    INNER JOIN user_credentials c ON c.user_id = u.id
    WHERE u.tenant_id = $1
      AND LOWER(u.email) = LOWER($2)
      AND u.deleted_at IS NULL
  `,
  LIST_BY_TENANT: `
    SELECT u.*
    FROM users u
    WHERE u.tenant_id = $1
      AND u.deleted_at IS NULL
    ORDER BY u.created_at DESC
    LIMIT $2 OFFSET $3
  `,
  COUNT_BY_TENANT: `
    SELECT COUNT(*)::int AS total
    FROM users u
    WHERE u.tenant_id = $1
      AND u.deleted_at IS NULL
  `,
  CREATE: `
    INSERT INTO users (tenant_id, username, email, display_name, status, identity_source)
    VALUES ($1, $2, $3, $4, $5, $6)
    RETURNING *
  `,
};
