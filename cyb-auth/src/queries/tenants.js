module.exports = {
  FIND_BY_ID: `
    SELECT * FROM tenants
    WHERE id = $1 AND deleted_at IS NULL
  `,
  FIND_BY_SLUG: `
    SELECT * FROM tenants
    WHERE slug = $1 AND deleted_at IS NULL
  `,
};
