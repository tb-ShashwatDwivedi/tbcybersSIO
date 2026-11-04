module.exports = {
  LIST_PRODUCTS: `
    SELECT * FROM products
    WHERE is_enabled = true
    ORDER BY code
  `,
  LIST_PERMISSIONS: `
    SELECT p.*,
           pr.code AS product_code,
           r.code AS resource_code,
           a.code AS action_code
    FROM permissions p
    INNER JOIN products pr ON pr.id = p.product_id
    INNER JOIN resources r ON r.id = p.resource_id
    INNER JOIN actions a ON a.id = p.action_id
    WHERE p.is_enabled = true
    ORDER BY p.permission_key
    LIMIT $1 OFFSET $2
  `,
  FIND_PERMISSION_BY_KEY: `
    SELECT p.*
    FROM permissions p
    WHERE p.permission_key = $1
      AND p.is_enabled = true
  `,
};
