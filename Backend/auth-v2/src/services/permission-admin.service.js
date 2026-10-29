import { ConflictError, NotFoundError, ValidationError } from '../lib/app-error.js';
import { assertProductCatalogAdmin } from '../lib/product-catalog-admin.js';
import * as permissionRepo from '../repositories/permission.repository.js';
import { recordAudit } from './audit.service.js';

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
  if (!row) throw new NotFoundError('Permission not found');
  return row;
}

export async function createPermission(body, req) {
  const productCode = String(body?.productCode || '').trim();
  const resourceInput = body?.resourceCode ?? body?.resource;
  const actionCode = normalizeActionCode(body?.actionCode);
  const resourceCode = slugifyResource(resourceInput);
  const resourceName = String(body?.resourceName || resourceCode).trim() || resourceCode;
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
  const row = await permissionRepo.createPermission({
    productId: product.id,
    resourceId,
    actionId,
    permissionKey,
    description: description || permissionKey,
  });

  await recordAudit({
    tenantId: req.tenantId,
    eventType: 'USER_UPDATED',
    resourceCode: 'permission',
    actionCode: 'create',
    reason: `Permission ${permissionKey} created`,
  }, req);

  return row;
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
