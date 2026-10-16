import * as roleRepo from '../repositories/role.repository.js';
import { NotFoundError, ValidationError } from '../lib/app-error.js';
import { assertNotOpenApiPlaceholder } from '../lib/openapi-placeholder.js';
import { recordAudit } from './audit.service.js';
import { extractPaginatedRows } from '../lib/pagination.js';

export async function listRoles(tenantId, filters) {
  const rows = await roleRepo.listRoles(tenantId, filters);
  return extractPaginatedRows(rows);
}

export async function getRole(tenantId, roleId) {
  const role = await roleRepo.findById(tenantId, roleId);
  if (!role) throw new NotFoundError('Role not found');
  const permissions = await roleRepo.getRolePermissions(tenantId, roleId);
  return { ...role, permissions };
}

export async function createRole(tenantId, data, req) {
  if (!data.name) throw new ValidationError('name is required');
  assertNotOpenApiPlaceholder('name', data.name);
  if (data.description != null) assertNotOpenApiPlaceholder('description', data.description);
  const role = await roleRepo.createRole(tenantId, data);

  if (data.permissionIds?.length) {
    const found = await roleRepo.findPermissionIds(data.permissionIds);
    if (found.length !== data.permissionIds.length) {
      throw new ValidationError('One or more permissionIds are invalid');
    }
    await roleRepo.setRolePermissions(tenantId, role.id, data.permissionIds, req.user?.id);
  }

  await recordAudit({
    tenantId,
    eventType: 'ROLE_CREATED',
    targetRoleId: role.id,
    resourceCode: 'role',
    actionCode: 'create',
  }, req);

  return role;
}

export async function updateRole(tenantId, roleId, data, req) {
  if (data.name != null) assertNotOpenApiPlaceholder('name', data.name);
  if (data.description != null) assertNotOpenApiPlaceholder('description', data.description);

  const existing = await roleRepo.findById(tenantId, roleId);
  if (!existing) throw new NotFoundError('Role not found');

  let role = existing;
  if (existing.is_system) {
    if (data.name != null && data.name !== existing.name) {
      throw new ValidationError('System role name cannot be changed');
    }
    if (data.status != null && data.status !== existing.status) {
      throw new ValidationError('System role status cannot be changed');
    }
    if (data.description != null && data.description !== existing.description) {
      role = await roleRepo.updateRoleDescription(tenantId, roleId, data.description) ?? existing;
    }
  } else {
    role = await roleRepo.updateRole(tenantId, roleId, data);
    if (!role) throw new NotFoundError('Role not found');
  }

  if (data.permissionIds) {
    const found = await roleRepo.findPermissionIds(data.permissionIds);
    if (found.length !== data.permissionIds.length) {
      throw new ValidationError('One or more permissionIds are invalid');
    }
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

  return getRole(tenantId, roleId);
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
