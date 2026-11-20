import * as roleRepo from '../repositories/role.repository.js';
import { NotFoundError, ValidationError } from '../lib/app-error.js';
import { assertNotOpenApiPlaceholder } from '../lib/openapi-placeholder.js';
import { resolveProductId } from '../lib/resolve-product-id.js';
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