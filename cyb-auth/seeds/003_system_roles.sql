-- System roles per default tenant. Permission mappings added via application seed or admin API.

INSERT INTO roles (tenant_id, name, description, status, is_system)
SELECT t.id, r.name, r.description, 'active', true
FROM tenants t
CROSS JOIN (
  VALUES
    ('super_admin', 'Full platform access'),
    ('admin', 'Tenant administrator'),
    ('user', 'Standard user')
) AS r(name, description)
WHERE t.slug = 'default'
  AND NOT EXISTS (
    SELECT 1 FROM roles existing
    WHERE existing.tenant_id = t.id
      AND existing.name = r.name
      AND existing.deleted_at IS NULL
  );
