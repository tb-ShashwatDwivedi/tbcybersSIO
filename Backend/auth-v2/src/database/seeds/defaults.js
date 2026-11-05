import { query, withTransaction } from '../pool.js';
import { env } from '../../config/env.js';
import { logger } from '../../logger/logger.js';
import { hashPassword } from '../../lib/password.js';
import { parseEmailForAuth } from '../../lib/email.js';
import { IAM_PRODUCT_CODE } from '../../config/constants.js';
import { getInitialPasswordSettingsForTenant } from '../../lib/password-policy.js';

const SCHEMA = env.pgSchema;

export async function seedDefaults() {
  const tenantSlug = process.env.PLATFORM_TENANT_SLUG || process.env.DEFAULT_TENANT_SLUG || 'platform';
  const adminUsername = process.env.DEFAULT_ADMIN_USERNAME || 'admin';
  const adminEmail = parseEmailForAuth(process.env.DEFAULT_ADMIN_EMAIL || 'admin@cybersio.local');
  if (!adminEmail) {
    throw new Error('DEFAULT_ADMIN_EMAIL is invalid');
  }
  const adminPassword = process.env.DEFAULT_ADMIN_PASSWORD || 'ChangeMe123!';

  const existingTenant = await query(
    `SELECT id FROM ${SCHEMA}.tenants WHERE slug = $1 AND deleted_at IS NULL`,
    [tenantSlug]
  );

  if (existingTenant.rows.length > 0) {
    logger.info('Platform tenant already exists', { slug: tenantSlug });
    return;
  }

  await withTransaction(async (client) => {
    const tenantRes = await client.query(
      `INSERT INTO ${SCHEMA}.tenants (name, slug, status, settings)
       VALUES ($1, $2, 'active', $3::jsonb)
       RETURNING id`,
      [
        'Platform',
        tenantSlug,
        JSON.stringify({
          is_platform: true,
          mfa_required: false,
          password: getInitialPasswordSettingsForTenant(),
        }),
      ]
    );
    const tenantId = tenantRes.rows[0].id;

    const iamProduct = await client.query(
      `SELECT id FROM ${SCHEMA}.products WHERE code = $1 LIMIT 1`,
      [IAM_PRODUCT_CODE]
    );
    const iamProductId = iamProduct.rows[0]?.id ?? null;

    const roleRes = await client.query(
      `INSERT INTO ${SCHEMA}.roles (tenant_id, product_id, name, description, status, is_system)
       VALUES ($1, $2, 'SUPER_ADMIN', 'Platform super administrator — manages all tenants', 'active', true)
       RETURNING id`,
      [tenantId, iamProductId]
    );
    const roleId = roleRes.rows[0].id;

    const perms = await client.query(
      `SELECT id, permission_key FROM ${SCHEMA}.permissions WHERE permission_key LIKE $1`,
      [`${IAM_PRODUCT_CODE}.%`]
    );

    for (const perm of perms.rows) {
      await client.query(
        `INSERT INTO ${SCHEMA}.role_permissions (role_id, permission_id)
         VALUES ($1, $2)
         ON CONFLICT DO NOTHING`,
        [roleId, perm.id]
      );
    }

    const userRes = await client.query(
      `INSERT INTO ${SCHEMA}.users (tenant_id, username, email, display_name, status, identity_source)
       VALUES ($1, $2, $3, $4, 'active', 'local')
       RETURNING id`,
      [tenantId, adminUsername, adminEmail, 'Platform Administrator']
    );
    const userId = userRes.rows[0].id;

    const passwordHash = await hashPassword(adminPassword);
    await client.query(
      `INSERT INTO ${SCHEMA}.user_credentials (user_id, password_hash)
       VALUES ($1, $2)`,
      [userId, passwordHash]
    );

    await client.query(
      `INSERT INTO ${SCHEMA}.user_roles (user_id, role_id)
       VALUES ($1, $2)
       ON CONFLICT DO NOTHING`,
      [userId, roleId]
    );
  });

  logger.info('Platform tenant and SUPER_ADMIN user seeded', {
    tenantSlug,
    adminUsername,
  });
}
