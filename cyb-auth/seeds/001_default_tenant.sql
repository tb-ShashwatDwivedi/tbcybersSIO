INSERT INTO tenants (name, slug, status, settings)
VALUES ('Default Tenant', 'default', 'active', '{}'::jsonb)
ON CONFLICT (slug) DO NOTHING;
