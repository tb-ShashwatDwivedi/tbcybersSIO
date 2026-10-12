import { withTransaction } from '../database/pool.js';
import * as userRepo from '../repositories/user.repository.js';
import * as credentialRepo from '../repositories/credential.repository.js';
import * as roleRepo from '../repositories/role.repository.js';
import { hashPassword } from '../lib/password.js';
import { NotFoundError, ValidationError, ConflictError } from '../lib/app-error.js';
import { recordAudit } from './audit.service.js';
import { extractPaginatedRows } from '../lib/pagination.js';

export async function listUsers(tenantId, filters) {
  const rows = await userRepo.listUsers(tenantId, filters);
  return extractPaginatedRows(rows);
}

export async function getUser(tenantId, userId) {
  const user = await userRepo.findById(tenantId, userId);
  if (!user) throw new NotFoundError('User not found');

  const roles = await userRepo.getUserRoles(tenantId, userId);
  const groups = await userRepo.getUserGroups(tenantId, userId);
  const profiles = await userRepo.getUserProfiles(tenantId, userId);

  return { ...user, roles, groups, profiles };
}

function omitTenantIdField(data) {
  if (!data || typeof data !== 'object') return data;
  const { tenantId: _omit, ...rest } = data;
  return rest;
}

export async function createUser(tenantId, data, req) {
  const payload = omitTenantIdField(data);
  if (!payload.username || !payload.email) throw new ValidationError('username and email are required');
  if (!payload.password) throw new ValidationError('password is required for local users');

  try {
    let created;
    await withTransaction(async (client) => {
      created = await userRepo.createUser(tenantId, payload, client);
      await credentialRepo.createCredential(created.id, await hashPassword(payload.password), client);

      if (payload.roleIds?.length) {
        const roles = await roleRepo.findRolesByIds(tenantId, payload.roleIds, client);
        if (roles.length !== payload.roleIds.length) {
          throw new ValidationError('One or more roleIds are invalid');
        }
        for (const roleId of payload.roleIds) {
          await roleRepo.assignUserRole(created.id, roleId, req.user?.id, client);
        }
      }
    });

    await recordAudit({
      tenantId,
      eventType: 'USER_CREATED',
      targetUserId: created.id,
      resourceCode: 'user',
      actionCode: 'create',
    }, req);

    return created;
  } catch (err) {
    if (err.code === '23505') throw new ConflictError('Username or email already exists');
    throw err;
  }
}

export async function updateUser(tenantId, userId, data, req) {
  const payload = omitTenantIdField(data);
  const updated = await userRepo.updateUser(tenantId, userId, payload);
  if (!updated) throw new NotFoundError('User not found');

  if (payload.password) {
    await credentialRepo.updatePassword(userId, await hashPassword(payload.password));
  }

  await recordAudit({
    tenantId,
    eventType: payload.status ? 'USER_STATUS_CHANGED' : 'USER_UPDATED',
    targetUserId: userId,
    resourceCode: 'user',
    actionCode: 'update',
  }, req);

  return updated;
}

export async function deleteUser(tenantId, userId, req) {
  const deleted = await userRepo.softDeleteUser(tenantId, userId);
  if (!deleted) throw new NotFoundError('User not found');

  await recordAudit({
    tenantId,
    eventType: 'USER_DELETED',
    targetUserId: userId,
    resourceCode: 'user',
    actionCode: 'delete',
  }, req);
}
