import { ConflictError, NotFoundError, ValidationError } from '../lib/app-error.js';
import {
  normalizeSeedPermissionItem,
  shouldUpsertCatalogPermissionItem,
} from '../lib/seed-permission-normalize.js';
import { isCatalogHiddenPermissionKey } from '../lib/super-admin-only-permissions.js';
import { assertProductCatalogAdmin } from '../lib/product-catalog-admin.js';
import * as permissionRepo from '../repositories/permission.repository.js';
import { recordAudit } from './audit.service.js';
import { logger } from '../logger/logger.js';
import {
  seedPermissions,
  purgeLegacyTbiamPermissions,
  purgeTbsoarCatalogPermissions,
  upsertCatalogPermissionByKey,
  countCatalogPermissionsByProduct,
  catalogMatchesPermissionKeys,
} from '../database/seeds/permission-catalog.js';
import { syncPlatformSuperAdminPermissions, syncTenantAdminPermissions } from './tenant.service.js';

function slugifyResource(value) {
  const slug = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!slug || slug.length > 100) {
    throw new ValidationError('resource must be 1–100 characters (letters, numbers, underscore)');
  }
  return slug;
}

function normalizeActionCode(value) {
  const code = String(value || '').trim().toLowerCase();
  if (!code || !/^[a-z][a-z0-9_]{0,99}$/.test(code)) {
    throw new ValidationError('action must be a valid action code');
  }
  return code;
}

export async function listActions() {
  return permissionRepo.listActions();
}

export async function listProducts() {
  return permissionRepo.listProducts();
}

export async function getPermission(permissionId) {
  const row = await permissionRepo.findById(permissionId);
  if (!row || isCatalogHiddenPermissionKey(row.permission_key)) {
    throw new NotFoundError('Permission not found');
  }
  return row;
}

const BULK_CREATE_MAX = 100;
const SEED_BODY_PERMISSIONS_MAX = 500;

// Intent: new catalog rows must reach SUPER_ADMIN/TENANT_ADMIN role_permissions without process restart.
async function syncSystemRolesAfterCatalogChange() {
  await syncPlatformSuperAdminPermissions();
  await syncTenantAdminPermissions();
}

async function insertCatalogPermission(body, req) {
  const productCode = String(body?.productCode ?? body?.product_code ?? body?.product ?? '').trim();
  const resourceInput = body?.resourceCode ?? body?.resource_code ?? body?.resource;
  const actionInput = body?.actionCode ?? body?.action_code ?? body?.action;
  const actionCode = normalizeActionCode(actionInput);
  const resourceCode = slugifyResource(resourceInput);
  const resourceName =
    String(body?.resourceName ?? body?.resource_name ?? resourceCode).trim() || resourceCode;
  const description = body?.description != null ? String(body.description).trim() : '';

  if (!productCode) {
    throw new ValidationError('productCode is required');
  }

  const product = await permissionRepo.findProductByCode(productCode);
  if (!product) {
    throw new ValidationError(`Unknown product: ${productCode}`);
  }

  await assertProductCatalogAdmin(req, product.code, 'permission', 'create');

  const permissionKey = `${productCode}.${resourceCode}.${actionCode}`;
  const existing = await permissionRepo.findByKey(permissionKey);
  if (existing) {
    throw new ConflictError(`Permission already exists: ${permissionKey}`);
  }

  const resourceId = await permissionRepo.upsertResource(product.id, resourceCode, resourceName);
  const actionId = await permissionRepo.ensureAction(actionCode);
  return permissionRepo.createPermission({
    productId: product.id,
    resourceId,
    actionId,
    permissionKey,
    description: description || permissionKey,
  });
}

export async function createPermission(body, req) {
  const row = await insertCatalogPermission(body, req);

  await recordAudit({
    tenantId: req.tenantId,
    eventType: 'USER_UPDATED',
    resourceCode: 'permission',
    actionCode: 'create',
    reason: `Permission ${row.permission_key} created`,
  }, req);

  await syncSystemRolesAfterCatalogChange();

  return row;
}

/** Create many catalog permissions; per-item errors collected without aborting the batch. */
export async function createPermissionsBulk(body, req) {
  const raw = body?.permissions ?? body?.items;
  if (!Array.isArray(raw)) {
    throw new ValidationError('permissions must be a non-empty array');
  }
  if (raw.length === 0) {
    throw new ValidationError('permissions must be a non-empty array');
  }
  if (raw.length > BULK_CREATE_MAX) {
    throw new ValidationError(`permissions exceeds maximum of ${BULK_CREATE_MAX}`);
  }

  const created = [];
  const errors = [];

  for (let index = 0; index < raw.length; index += 1) {
    try {
      if (req.serviceKeyAuth && shouldUpsertCatalogPermissionItem(raw[index])) {
        const normalized = normalizeSeedPermissionItem(raw[index]);
        const permissionKey = await upsertCatalogPermissionByKey(
          normalized.permissionKey,
          normalized.description,
          {
            resourceName: normalized.resourceName,
            productName: normalized.productName,
            isEnabled: normalized.isEnabled,
          }
        );
        created.push({ permission_key: permissionKey });
      } else {
        const row = await insertCatalogPermission(raw[index], req);
        created.push(row);
      }
    } catch (err) {
      errors.push({
        index,
        message: err.message,
        code: err.code || 'ERROR',
      });
    }
  }

  if (created.length > 0) {
    await recordAudit({
      tenantId: req.tenantId,
      eventType: 'USER_UPDATED',
      resourceCode: 'permission',
      actionCode: 'create',
      reason: `Bulk permission create: ${created.length} created, ${errors.length} failed`,
    }, req);
    await syncSystemRolesAfterCatalogChange();
  }

  return {
    created,
    errors,
    createdCount: created.length,
    errorCount: errors.length,
  };
}

export async function updatePermission(permissionId, body, req) {
  const existing = await permissionRepo.findById(permissionId);
  if (!existing) throw new NotFoundError('Permission not found');

  await assertProductCatalogAdmin(req, existing.product_code, 'permission', 'update');

  const description =
    body?.description !== undefined ? String(body.description).trim() : undefined;
  const isEnabled =
    body?.isEnabled !== undefined ? Boolean(body.isEnabled) : undefined;

  const row = await permissionRepo.updatePermission(permissionId, {
    description,
    isEnabled,
  });

  await recordAudit({
    tenantId: req.tenantId,
    eventType: 'USER_UPDATED',
    resourceCode: 'permission',
    actionCode: 'update',
    reason: `Permission ${existing.permission_key} updated`,
  }, req);

  return row;
}

async function upsertSeedBodyPermissions(rawBodyPermissions, req) {
  const permissionsFromBodyErrors = [];
  let permissionsFromBodyUpserted = 0;
  if (!Array.isArray(rawBodyPermissions) || rawBodyPermissions.length === 0) {
    return { permissionsFromBodyUpserted, permissionsFromBodyErrors };
  }
  if (rawBodyPermissions.length > SEED_BODY_PERMISSIONS_MAX) {
    throw new ValidationError(`permissions exceeds maximum of ${SEED_BODY_PERMISSIONS_MAX}`);
  }
  const upsertOne = async (item, index) => {
    try {
      if (shouldUpsertCatalogPermissionItem(item)) {
        const normalized = normalizeSeedPermissionItem(item);
        await upsertCatalogPermissionByKey(normalized.permissionKey, normalized.description, {
          resourceName: normalized.resourceName,
          productName: normalized.productName,
          isEnabled: normalized.isEnabled,
        });
      } else {
        await insertCatalogPermission(item, req);
      }
      permissionsFromBodyUpserted += 1;
    } catch (err) {
      permissionsFromBodyErrors.push({
        index,
        message: err.message,
        code: err.code || 'ERROR',
      });
    }
  };

  // Intent: finish tbSOAR body upsert before clients time out / call role seed (~79 rows).
  const BODY_UPSERT_CHUNK = 16;
  for (let offset = 0; offset < rawBodyPermissions.length; offset += BODY_UPSERT_CHUNK) {
    const slice = rawBodyPermissions.slice(offset, offset + BODY_UPSERT_CHUNK);
    await Promise.all(slice.map((item, j) => upsertOne(item, offset + j)));
  }
  return { permissionsFromBodyUpserted, permissionsFromBodyErrors };
}

function bodyPermissionKeys(rawBodyPermissions) {
  if (!Array.isArray(rawBodyPermissions)) return [];
  const keys = [];
  for (const item of rawBodyPermissions) {
    keys.push(normalizeSeedPermissionItem(item).permissionKey);
  }
  return keys;
}

/** Re-run static catalog seed (idempotent). Optional legacy purge + role permission sync. */
export async function seedPermissionCatalog(body, req) {
  const purgeLegacyTbiam = body?.purgeLegacyTbiam !== false;
  const syncRoles = body?.syncRoles !== false;
  const purgeTbsoar = body?.purgeTbsoar === true;
  const rawBodyPermissions = body?.permissions ?? body?.items;

  let bodyKeys = [];
  try {
    bodyKeys = bodyPermissionKeys(rawBodyPermissions);
  } catch (err) {
    throw new ValidationError(err.message || 'Invalid permissions in request body');
  }

  const alreadySeeded =
    bodyKeys.length > 0 && (await catalogMatchesPermissionKeys(bodyKeys));

  logger.info('Permission catalog seed API body', {
    purgeTbsoar,
    bodyPermissionRows: Array.isArray(rawBodyPermissions) ? rawBodyPermissions.length : 0,
    alreadySeeded,
  });

  let tbsoarPurged = 0;
  let permissionsFromBodyUpserted = 0;
  const permissionsFromBodyErrors = [];

  // Intent: body product keys first so role-by-permission-keys can succeed while static IAM seed runs.
  if (!alreadySeeded && bodyKeys.length > 0) {
    if (purgeTbsoar) {
      const purge = await purgeTbsoarCatalogPermissions();
      tbsoarPurged = purge.removed;
    }
    const bodyResult = await upsertSeedBodyPermissions(rawBodyPermissions, req);
    permissionsFromBodyUpserted = bodyResult.permissionsFromBodyUpserted;
    permissionsFromBodyErrors.push(...bodyResult.permissionsFromBodyErrors);
    logger.info('Permission catalog seed body upsert finished', {
      permissionsFromBodyUpserted,
      permissionsFromBodyErrorCount: permissionsFromBodyErrors.length,
    });
  } else if (alreadySeeded) {
    logger.info('Permission catalog seed skipped body upsert — catalog already matches', {
      permissionKeys: bodyKeys.length,
    });
  }

  const seedResult = await seedPermissions();

  if (purgeLegacyTbiam) {
    await purgeLegacyTbiamPermissions();
  }
  if (syncRoles && !alreadySeeded) {
    await syncPlatformSuperAdminPermissions();
    await syncTenantAdminPermissions();
  }

  const catalogCountsByProduct = await countCatalogPermissionsByProduct([
    'tbsiem',
    'tbsoar',
    'tbnac',
    'cybersio',
  ]);

  if (!req.serviceKeyAuth) {
    await recordAudit(
      {
        tenantId: req.tenantId,
        eventType: 'USER_UPDATED',
        resourceCode: 'permission',
        actionCode: 'create',
        reason:
          permissionsFromBodyUpserted > 0
            ? `Permission catalog seeded via API (body upserted=${permissionsFromBodyUpserted})`
            : 'Permission catalog seeded via API',
      },
      req
    );
  }

  logger.info('Permission catalog seed API complete', {
    permissionsProcessed: seedResult.permissionsProcessed,
    permissionsFromBodyUpserted,
    alreadySeeded,
    catalogCountsByProduct,
  });

  return {
    ...seedResult,
    alreadySeeded,
    message: alreadySeeded
      ? 'Permission catalog already seeded; no purge or body upsert needed'
      : undefined,
    catalogCountsByProduct,
    permissionsFromBodyUpserted,
    permissionsFromBodyErrorCount: permissionsFromBodyErrors.length,
    permissionsFromBodyErrors:
      permissionsFromBodyErrors.length > 0 ? permissionsFromBodyErrors : undefined,
    tbsoarPurged,
    purgeTbsoar,
    purgeLegacyTbiam,
    syncRoles: syncRoles && !alreadySeeded,
  };
}

export async function deletePermission(permissionId, req) {
  const existing = await permissionRepo.findById(permissionId);
  if (!existing) throw new NotFoundError('Permission not found');

  await assertProductCatalogAdmin(req, existing.product_code, 'permission', 'delete');

  await permissionRepo.deletePermission(permissionId);

  await recordAudit({
    tenantId: req.tenantId,
    eventType: 'USER_UPDATED',
    resourceCode: 'permission',
    actionCode: 'delete',
    reason: `Permission ${existing.permission_key} deleted`,
  }, req);
}
