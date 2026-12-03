import { query, withTransaction } from '../pool.js';
import { env } from '../../config/env.js';
import { logger } from '../../logger/logger.js';
import { hashPassword } from '../../lib/password.js';
import { parseEmailForAuth } from '../../lib/email.js';

const SCHEMA = env.pgSchema;
const GUAC_ADMIN_EMAIL = 'guac@gmail.com';

/** Idempotent: platform local user for tbPAM/Guacamole defaults (env TBPAM_CORE_* or guacadmin). */
export async function runSeedGuacAdminUser() {
  const tenantSlug = process.env.PLATFORM_TENANT_SLUG || process.env.DEFAULT_TENANT_SLUG || 'platform';
  const username = (env.tbpamCoreUsername || 'guacadmin').trim();
  const password = env.tbpamCorePassword || 'Admin@123456';
  const email = parseEmailForAuth(GUAC_ADMIN_EMAIL);
  if (!username || !email) {
    throw new Error('seed_guac_admin_user: username and email are required');
  }

  const tenantRes = await query(
    `SELECT id FROM ${SCHEMA}.tenants WHERE slug = $1 AND deleted_at IS NULL LIMIT 1`,
    [tenantSlug]
  );
  if (tenantRes.rows.length === 0) {
    logger.info('seed_guac_admin_user skipped — platform tenant missing', { tenantSlug });
    return;
  }
  const tenantId = tenantRes.rows[0].id;

  const existing = await query(
    `SELECT u.id
     FROM ${SCHEMA}.users u
     WHERE u.deleted_at IS NULL
       AND u.tenant_id = $1
       AND (u.username = $2 OR lower(u.email) = lower($3))
     LIMIT 1`,
    [tenantId, username, email]
  );
  if (existing.rows.length > 0) {
    logger.info('seed_guac_admin_user skipped — user already exists', { username, email });
    return;
  }

  const superAdminRole = await query(
    `SELECT id FROM ${SCHEMA}.roles
     WHERE tenant_id = $1 AND name = 'SUPER_ADMIN' AND deleted_at IS NULL
     LIMIT 1`,
    [tenantId]
  );
  const roleId = superAdminRole.rows[0]?.id ?? null;

  await withTransaction(async (client) => {
    const userRes = await client.query(
      `INSERT INTO ${SCHEMA}.users (tenant_id, username, email, display_name, status, identity_source)
       VALUES ($1, $2, $3, $4, 'active', 'local')
       RETURNING id`,
      [tenantId, username, email, 'Guacamole Administrator']
    );
    const userId = userRes.rows[0].id;

    const passwordHash = await hashPassword(password);
    await client.query(
      `INSERT INTO ${SCHEMA}.user_credentials (user_id, password_hash)
       VALUES ($1, $2)
       ON CONFLICT (user_id) DO NOTHING`,
      [userId, passwordHash]
    );

    if (roleId) {
      await client.query(
        `INSERT INTO ${SCHEMA}.user_roles (user_id, role_id)
         VALUES ($1, $2)
         ON CONFLICT DO NOTHING`,
        [userId, roleId]
      );
    }
  });

  logger.info('seed_guac_admin_user applied', { tenantSlug, username, email });
}