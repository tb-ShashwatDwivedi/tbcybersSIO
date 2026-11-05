module.exports = {
  USER_HAS_PERMISSION: `
    SELECT 1
    FROM user_roles ur
    INNER JOIN roles r ON r.id = ur.role_id
    INNER JOIN role_permissions rp ON rp.role_id = r.id
    INNER JOIN permissions p ON p.id = rp.permission_id
    WHERE ur.user_id = $1
      AND r.tenant_id = $2
      AND r.deleted_at IS NULL
      AND r.status = 'active'
      AND (ur.expires_at IS NULL OR ur.expires_at > now())
      AND p.permission_key = $3
      AND p.is_enabled = true
    LIMIT 1
  `,
  LIST_USER_PERMISSION_KEYS: `
    SELECT DISTINCT p.permission_key
    FROM user_roles ur
    INNER JOIN roles r ON r.id = ur.role_id
    INNER JOIN role_permissions rp ON rp.role_id = r.id
    INNER JOIN permissions p ON p.id = rp.permission_id
    WHERE ur.user_id = $1
      AND r.tenant_id = $2
      AND r.deleted_at IS NULL
      AND r.status = 'active'
      AND (ur.expires_at IS NULL OR ur.expires_at > now())
      AND p.is_enabled = true
    ORDER BY p.permission_key
  `,
};
