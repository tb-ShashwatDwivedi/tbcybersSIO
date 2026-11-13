import * as groupRepo from '../repositories/group.repository.js';
import { NotFoundError, ValidationError } from '../lib/app-error.js';
import { extractPaginatedRows } from '../lib/pagination.js';
import { assertRoleIdsExcludeSuperAdmin } from '../lib/platform-super-admin.js';

export async function listGroups(tenantId, filters) {
  const rows = await groupRepo.listGroups(tenantId, filters);
  return extractPaginatedRows(rows);
}

export async function getGroup(tenantId, groupId) {
  const group = await groupRepo.findById(tenantId, groupId);
  if (!group) throw new NotFoundError('Group not found');
  const members = await groupRepo.getMembers(tenantId, groupId);
  const roles = await groupRepo.getGroupRoles(tenantId, groupId);
  return { ...group, members, roles };
}

export async function createGroup(tenantId, data, req) {
  if (!data.name) throw new ValidationError('name is required');
  const group = await groupRepo.createGroup(tenantId, data);
  if (data.memberIds) await groupRepo.setMembers(group.id, data.memberIds);
  if (data.roleIds) {
    await assertRoleIdsExcludeSuperAdmin(tenantId, data.roleIds);
    await groupRepo.setGroupRoles(tenantId, group.id, data.roleIds, req.user?.id);
  }
  return group;
}

export async function updateGroup(tenantId, groupId, data, req) {
  const group = await groupRepo.updateGroup(tenantId, groupId, {
    name: data.name,
    description: data.description,
    isEnabled: data.isEnabled ?? data.is_enabled,
  });
  if (!group) throw new NotFoundError('Group not found');
  if (data.memberIds) await groupRepo.setMembers(groupId, data.memberIds);
  if (data.roleIds) {
    await assertRoleIdsExcludeSuperAdmin(tenantId, data.roleIds);
    await groupRepo.setGroupRoles(tenantId, groupId, data.roleIds, req.user?.id);
  }
  return group;
}

export async function deleteGroup(tenantId, groupId) {
  const deleted = await groupRepo.deleteGroup(tenantId, groupId);
  if (!deleted) throw new NotFoundError('Group not found');
}
