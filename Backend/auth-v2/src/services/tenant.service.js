import { withTransaction, query } from '../database/pool.js';
import { env } from '../config/env.js';
import { CYBERSIO_PRODUCT_CODE, CYBERSIO_ADMIN_RESOURCES } from '../config/constants.js';
import { superAdminOnlyPermissionLikePatterns } from '../lib/super-admin-only-permissions.js';
import * as tenantRepo from '../repositories/tenant.repository.js';
import * as userRepo from '../repositories/user.repository.js';
import * as credentialRepo from '../repositories/credential.repository.js';
import { hashPassword } from '../lib/password.js';
import { NotFoundError, ValidationError, ConflictError } from '../lib/app-error.js';
import { recordAudit } from './audit.service.js';
import { extractPaginatedRows } from '../lib/pagination.js';
import { parseEmailForAuth } from '../lib/email.js';
import { mergeTenantSettingsWithPasswordDefaults } from '../lib/password-policy.js';

const SCHEMA = env.pgSchema;

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function normalizeSlug(slug) {
  return slug.trim().toLowerCase();
}

function validateSlug(slug) {
  if (!slug || slug.length < 2 || slug.length > 100) {
    throw new ValidationError('slug must be 2–100 characters');
  }
  if (!SLUG_PATTERN.test(slug)) {
    throw new ValidationError('slug must be lowercase alphanumeric with optional hyphens');
  }
}

async function seedTenantAdminRole(client, tenantId) {
  const iamProduct = await client.query(
    `SELECT id FROM ${SCHEMA}.products WHERE code = $1 LIMIT 1`,
    [CYBERSIO_PRODUCT_CODE]
  );
  const iamProductId = iamProduct.rows[0]?.id ?? null;

  const roleRes = await client.query(
    `INSERT INTO ${SCHEMA}.roles (tenant_id, product_id, name, description, status, is_system)
     VALUES ($1, $2, 'TENANT_ADMIN', 'Tenant administrator', 'active', true)
     RETURNING id`,
    [tenantId, iamProductId]
  );
  const roleId = roleRes.rows[0].id;

  const perms = await client.query(
    `SELECT id FROM ${SCHEMA}.permissions
     WHERE permission_key LIKE $1
       AND permission_key NOT LIKE ALL($2::text[])
       AND split_part(permission_key, '.', 2) = ANY($3::text[])`,
    [`${CYBERSIO_PRODUCT_CODE}.%`, superAdminOnlyPermissionLikePatterns(), CYBERSIO_ADMIN_RESOURCES]
  );

  for (const perm of perms.rows) {
    await client.query(
      `INSERT INTO ${SCHEMA}.role_permissions (role_id, permission_id)
       VALUES ($1, $2)
       ON CONFLICT DO NOTHING`,
      [roleId, perm.id]
    );
  }

  return roleId;
}

export async function listTenants(filters) {
  const rows = await tenantRepo.listTenants(filters);
  return extractPaginatedRows(rows);
}

export async function getTenant(tenantId) {
  const tenant = await tenantRepo.findById(tenantId);
  if (!tenant) throw new NotFoundError('Tenant not found');
  return tenant;
}

export async function createTenant(data, req) {
  if (!data.name) throw new ValidationError('name is required');
  if (!data.slug) throw new ValidationError('slug is required');


  const slug = normalizeSlug(data.slug);
  validateSlug(slug);

  if (data.adminUsername && !data.adminPassword) {
    throw new ValidationError('adminPassword is required when adminUsername is set');
  }

  try {
    let tenant;
    let adminUser = null;

    await withTransaction(async (client) => {
      tenant = await tenantRepo.createTenant(
        {
          name: data.name,
          slug,
          status: data.status,
          settings: mergeTenantSettingsWithPasswordDefaults(data.settings),
        },
        client
      );

      const tenantAdminRoleId = await seedTenantAdminRole(client, tenant.id);

      if (data.adminUsername) {
        if (!data.adminEmail) {
          throw new ValidationError('adminEmail is required when adminUsername is set');
        }
        const adminEmail = parseEmailForAuth(data.adminEmail);
        if (!adminEmail) {
          throw new ValidationError('adminEmail is invalid');
        }

        adminUser = await userRepo.createUser(
          tenant.id,
          {
            username: data.adminUsername,
            email: adminEmail,
            displayName: data.adminDisplayName || data.adminUsername,
            status: 'active',
            identitySource: 'local',
          },
          client
        );

        await credentialRepo.createCredential(
          adminUser.id,
          await hashPassword(data.adminPassword),
          client
        );

        await client.query(
          `INSERT INTO ${SCHEMA}.user_roles (user_id, role_id, assigned_by)
           VALUES ($1, $2, $3)
           ON CONFLICT DO NOTHING`,
          [adminUser.id, tenantAdminRoleId, req.user?.id ?? null]
        );
      }
    });

    await recordAudit({
      tenantId: req.tenantId,
      eventType: 'TENANT_CREATED',
      resourceCode: 'tenant',
      actionCode: 'create',
      contextSnapshot: { targetTenantId: tenant.id, slug: tenant.slug },
    }, req);

    return { ...tenant, adminUser };
  } catch (err) {
    if (err.code === '23505') {
      throw new ConflictError('Tenant slug or admin email already exists');
    }
    throw err;
  }
}

export async function updateTenant(tenantId, data, req) {
  const payload = { ...data };
  if (payload.slug) {
    payload.slug = normalizeSlug(payload.slug);
    validateSlug(payload.slug);
  }

  try {
    const tenant = await tenantRepo.updateTenant(tenantId, payload);
    if (!tenant) throw new NotFoundError('Tenant not found');

    await recordAudit({
      tenantId: req.tenantId,
      eventType: 'TENANT_UPDATED',
      resourceCode: 'tenant',
      actionCode: 'update',
      contextSnapshot: { targetTenantId: tenantId },
    }, req);

    return tenant;
  } catch (err) {
    if (err.code === '23505') throw new ConflictError('Tenant slug already exists');
    throw err;
  }
}

export async function deleteTenant(tenantId, req) {
  const actorTenantId = req.tenantId;
  if (tenantId === actorTenantId) {
    throw new ValidationError('Cannot delete your own tenant');
  }

  const deleted = await tenantRepo.softDeleteTenant(tenantId);
  if (!deleted) throw new NotFoundError('Tenant not found');

  await recordAudit({
    tenantId: actorTenantId,
    eventType: 'TENANT_DELETED',
    resourceCode: 'tenant',
    actionCode: 'delete',
    contextSnapshot: { targetTenantId: tenantId },
  }, req);
}

/** Idempotent: SUPER_ADMIN role gets every enabled permission (all products). */
export async function grantAllEnabledPermissionsToRole(roleId, client = null) {
  const selectPerms = `SELECT id FROM ${SCHEMA}.permissions WHERE is_enabled = true`;
  const insertSql = `INSERT INTO ${SCHEMA}.role_permissions (role_id, permission_id)
     VALUES ($1, $2)
     ON CONFLICT DO NOTHING`;

  const perms = client ? await client.query(selectPerms) : await query(selectPerms);
  for (const { id: permissionId } of perms.rows) {
    if (client) {
      await client.query(insertSql, [roleId, permissionId]);
    } else {
      await query(insertSql, [roleId, permissionId], { isWrite: true });
    }
  }
}

/** Ensures platform SUPER_ADMIN has full catalog (tbsiem.*, tbsoar.*, cybersio.*, …). */
export async function syncPlatformSuperAdminPermissions() {
  const platformSlug = process.env.PLATFORM_TENANT_SLUG || 'platform';
  const legacySlug = process.env.DEFAULT_TENANT_SLUG || 'default';

  const tenantRes = await query(
    `SELECT t.id
     FROM ${SCHEMA}.tenants t
     INNER JOIN ${SCHEMA}.roles r
       ON r.tenant_id = t.id AND r.name = 'SUPER_ADMIN' AND r.deleted_at IS NULL
     WHERE t.deleted_at IS NULL
       AND (
         t.settings->>'is_platform' = 'true'
         OR t.slug = ANY($1::text[])
       )
     ORDER BY CASE WHEN t.slug = $2 THEN 0 ELSE 1 END
     LIMIT 1`,
    [[platformSlug, legacySlug], platformSlug]
  );
  if (!tenantRes.rows[0]) return;

  const roleRes = await query(
    `SELECT id FROM ${SCHEMA}.roles
     WHERE tenant_id = $1 AND name = 'SUPER_ADMIN' AND deleted_at IS NULL`,
    [tenantRes.rows[0].id]
  );
  if (!roleRes.rows[0]) return;

  await grantAllEnabledPermissionsToRole(roleRes.rows[0].id);
}

/** @deprecated Use syncPlatformSuperAdminPermissions */
export const syncSuperAdminPermissions = syncPlatformSuperAdminPermissions;

/** Backfill IAM tenant-admin permissions (e.g. cybersio.dashboard.read) on TENANT_ADMIN roles. */
export async function syncTenantAdminPermissions() {
  const roles = await query(
    `SELECT id FROM ${SCHEMA}.roles
     WHERE name = 'TENANT_ADMIN' AND deleted_at IS NULL`
  );
  if (!roles.rows.length) return;

  const perms = await query(
    `SELECT id FROM ${SCHEMA}.permissions
     WHERE permission_key LIKE $1
       AND permission_key NOT LIKE ALL($2::text[])
       AND split_part(permission_key, '.', 2) = ANY($3::text[])`,
    [`${CYBERSIO_PRODUCT_CODE}.%`, superAdminOnlyPermissionLikePatterns(), CYBERSIO_ADMIN_RESOURCES]
  );

  for (const { id: roleId } of roles.rows) {
    for (const perm of perms.rows) {
      await query(
        `INSERT INTO ${SCHEMA}.role_permissions (role_id, permission_id)
         VALUES ($1, $2)
         ON CONFLICT DO NOTHING`,
        [roleId, perm.id],
        { isWrite: true }
      );
    }
  }
}

/** Renames roles created via Swagger UI defaults (type placeholder "string"). */
export async function repairOpenApiPlaceholderRoleNames() {
  await query(
    `UPDATE ${SCHEMA}.roles
     SET name = 'Custom Role',
         description = CASE WHEN description = 'string' THEN NULL ELSE description END,
         updated_at = now()
     WHERE deleted_at IS NULL
       AND is_system = false
       AND name = 'string'`,
    [],
    { isWrite: true }
  );
}

/** Ensures every active tenant has a TENANT_ADMIN system role (older tenants may lack it). */
export async function ensureTenantAdminRoles() {
  const tenants = await query(
    `SELECT id FROM ${SCHEMA}.tenants WHERE deleted_at IS NULL`
  );

  for (const { id: tenantId } of tenants.rows) {
    const existing = await query(
      `SELECT id FROM ${SCHEMA}.roles
       WHERE tenant_id = $1 AND name = 'TENANT_ADMIN' AND deleted_at IS NULL`,
      [tenantId]
    );
    if (existing.rows.length > 0) continue;

    await withTransaction((client) => seedTenantAdminRole(client, tenantId));
  }
}
