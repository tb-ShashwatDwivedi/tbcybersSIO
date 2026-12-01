import * as roleRepo from '../repositories/role.repository.js';
import { NotFoundError, ValidationError } from '../lib/app-error.js';
import { assertNotOpenApiPlaceholder } from '../lib/openapi-placeholder.js';
import { resolveProductId, resolveProductIdByName } from '../lib/resolve-product-id.js';
import * as tenantRepo from '../repositories/tenant.repository.js';
import { recordAudit } from './audit.service.js';
import { extractPaginatedRows } from '../lib/pagination.js';
import { assertNonSuperAdminRolePermissionKeys } from '../lib/super-admin-only-permissions.js';
import { SUPER_ADMIN_ROLE_NAME } from '../lib/super-admin-sql.js';

async function assertPermissionsForProduct(productId, permissionIds) {
  if (!permissionIds?.length || !productId) return;
  const found = await roleRepo.findPermissionIdsForProduct(permissionIds, productId);
  if (found.length !== permissionIds.length) {
    throw new ValidationError('One or more permissionIds are invalid for this productId');
  }
}

async function assertAssignableRolePermissions(roleName, permissionIds) {
  if (!permissionIds?.length) return;
  const keys = await roleRepo.findPermissionKeysByIds(permissionIds);
  assertNonSuperAdminRolePermissionKeys(keys, roleName);
}

export async function listRoles(tenantId, filters) {
  const rows = await roleRepo.listRoles(tenantId, filters);
  return extractPaginatedRows(rows);
}

function assertRoleVisible(role) {
  if (role?.name === SUPER_ADMIN_ROLE_NAME) throw new NotFoundError('Role not found');
}

export async function getRole(tenantId, roleId, req) {
  const role = await roleRepo.findById(tenantId, roleId);
  if (!role) throw new NotFoundError('Role not found');
  assertRoleVisible(role);
  const permissions = await roleRepo.getRolePermissions(tenantId, roleId);
  return { ...role, permissions };
}

export async function createRole(tenantId, data, req) {
  if (!data.name) throw new ValidationError('name is required');
  assertNotOpenApiPlaceholder('name', data.name);
  if (data.description != null) assertNotOpenApiPlaceholder('description', data.description);

  const productId = await resolveProductId(data, { required: true });
  await assertPermissionsForProduct(productId, data.permissionIds);
  await assertAssignableRolePermissions(data.name, data.permissionIds);

  const role = await roleRepo.createRole(tenantId, { ...data, productId });

  if (data.permissionIds?.length) {
    await roleRepo.setRolePermissions(tenantId, role.id, data.permissionIds, req.user?.id);
  }

  await recordAudit({
    tenantId,
    eventType: 'ROLE_CREATED',
    targetRoleId: role.id,
    resourceCode: 'role',
    actionCode: 'create',
  }, req);

  return getRole(tenantId, role.id, req);
}

/**
 * Intent: service-key automation — validate once, then create the same role in every tenant.
 * Errors: 400 VALIDATION_ERROR for missing/unknown productName or permission keys (no partial writes).
 */
export async function createRoleWithPermissionKeysAllTenants(data, req) {
  if (!Array.isArray(data.permissionKeys) || data.permissionKeys.length === 0) {
    throw new ValidationError('permissionKeys must be a non-empty array');
  }
  const permissionKeys = [
    ...new Set(data.permissionKeys.map((key) => String(key).trim()).filter(Boolean)),
  ];
  if (!permissionKeys.length) {
    throw new ValidationError('permissionKeys must contain at least one key');
  }

  if (!data.name) throw new ValidationError('name is required');

  const productId = await resolveProductIdByName(data);

  const rows = await roleRepo.findEnabledPermissionsByKeys(permissionKeys);
  if (rows.length !== permissionKeys.length) {
    const found = new Set(rows.map((row) => row.permission_key));
    const missing = permissionKeys.filter((key) => !found.has(key));
    throw new ValidationError(`Unknown or disabled permission keys: ${missing.join(', ')}`);
  }
  const permissionIds = rows.map((row) => row.id);
  await assertPermissionsForProduct(productId, permissionIds);
  await assertAssignableRolePermissions(data.name, permissionIds);

  const tenantIds = await tenantRepo.listActiveTenantIds();
  const created = [];
  const skipped = [];

  const rolePayload = {
    name: data.name,
    description: data.description,
    status: data.status,
    productId,
    permissionIds,
  };

  for (const tenantId of tenantIds) {
    const existing = await roleRepo.findByName(tenantId, data.name, productId);
    if (existing) {
      skipped.push({ tenantId, roleId: existing.id, reason: 'Role already exists for this product' });
      continue;
    }
    const role = await createRole(tenantId, rolePayload, req);
    created.push({ tenantId, roleId: role.id });
  }

  return {
    name: data.name,
    productId,
    productName: data.productName ?? data.product_name,
    permissionKeys,
    created,
    skipped,
    tenantCount: tenantIds.length,
  };
}

export async function updateRole(tenantId, roleId, data, req) {
  if (data.name != null) assertNotOpenApiPlaceholder('name', data.name);
  if (data.description != null) assertNotOpenApiPlaceholder('description', data.description);

  const existing = await roleRepo.findById(tenantId, roleId);
  if (!existing) throw new NotFoundError('Role not found');
  assertRoleVisible(existing);

  const productId =
    data.productId !== undefined || data.product_id !== undefined
      ? await resolveProductId(data, { required: true })
      : existing.product_id;

  await assertPermissionsForProduct(productId, data.permissionIds);
  await assertAssignableRolePermissions(existing.name, data.permissionIds);

  if (existing.is_system) {
    if (data.name != null && data.name !== existing.name) {
      throw new ValidationError('System role name cannot be changed');
    }
    if (data.status != null && data.status !== existing.status) {
      throw new ValidationError('System role status cannot be changed');
    }
    if (data.productId !== undefined || data.product_id !== undefined) {
      throw new ValidationError('System role productId cannot be changed');
    }
    if (data.description != null && data.description !== existing.description) {
      await roleRepo.updateRoleDescription(tenantId, roleId, data.description);
    }
  } else {
    const role = await roleRepo.updateRole(tenantId, roleId, {
      ...data,
      productId: data.productId !== undefined || data.product_id !== undefined ? productId : undefined,
    });
    if (!role) throw new NotFoundError('Role not found');
  }

  if (data.permissionIds) {
    await roleRepo.setRolePermissions(tenantId, roleId, data.permissionIds, req.user?.id);
    await recordAudit({
      tenantId,
      eventType: 'ROLE_PERMISSION_ASSIGNED',
      targetRoleId: roleId,
      resourceCode: 'role',
      actionCode: 'update',
    }, req);
  }

  await recordAudit({
    tenantId,
    eventType: 'ROLE_UPDATED',
    targetRoleId: roleId,
    resourceCode: 'role',
    actionCode: 'update',
  }, req);

  return getRole(tenantId, roleId, req);
}

export async function deleteRole(tenantId, roleId, req) {
  const deleted = await roleRepo.softDeleteRole(tenantId, roleId);
  if (!deleted) throw new NotFoundError('Role not found or is system role');

  await recordAudit({
    tenantId,
    eventType: 'ROLE_DELETED',
    targetRoleId: roleId,
    resourceCode: 'role',
    actionCode: 'delete',
  }, req);
}