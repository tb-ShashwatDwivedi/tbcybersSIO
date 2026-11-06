module.exports = {
  ASSIGN: `
    INSERT INTO user_roles (user_id, role_id, assigned_by, expires_at)
    VALUES ($1, $2, $3, $4)
    ON CONFLICT (user_id, role_id) DO NOTHING
    RETURNING *
  `,
  LIST_FOR_USER: `
    SELECT r.*
    FROM user_roles ur
    INNER JOIN roles r ON r.id = ur.role_id
    WHERE ur.user_id = $1
      AND r.deleted_at IS NULL
      AND r.status = 'active'
      AND (ur.expires_at IS NULL OR ur.expires_at > now())
  `,
};
