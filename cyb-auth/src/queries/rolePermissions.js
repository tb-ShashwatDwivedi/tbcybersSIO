module.exports = {
  ASSIGN: `
    INSERT INTO role_permissions (role_id, permission_id, assigned_by)
    VALUES ($1, $2, $3)
    ON CONFLICT (role_id, permission_id) DO NOTHING
    RETURNING *
  `,
  LIST_FOR_ROLE: `
    SELECT p.*
    FROM role_permissions rp
    INNER JOIN permissions p ON p.id = rp.permission_id
    WHERE rp.role_id = $1
      AND p.is_enabled = true
  `,
};
