module.exports = {
  LIST_BY_TENANT: `
    SELECT * FROM roles
    WHERE tenant_id = $1
      AND deleted_at IS NULL
    ORDER BY name
    LIMIT $2 OFFSET $3
  `,
  FIND_BY_ID: `
    SELECT * FROM roles
    WHERE id = $1
      AND tenant_id = $2
      AND deleted_at IS NULL
  `,
  CREATE: `
    INSERT INTO roles (tenant_id, name, description, status, is_system)
    VALUES ($1, $2, $3, $4, $5)
    RETURNING *
  `,
  UPDATE: `
    UPDATE roles
    SET name = COALESCE($3, name),
        description = COALESCE($4, description),
        status = COALESCE($5, status),
        updated_at = now()
    WHERE id = $1
      AND tenant_id = $2
      AND deleted_at IS NULL
    RETURNING *
  `,
};
