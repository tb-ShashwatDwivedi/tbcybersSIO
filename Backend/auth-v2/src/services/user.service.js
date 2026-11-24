import { withTransaction } from '../database/pool.js';
import * as userRepo from '../repositories/user.repository.js';
import * as credentialRepo from '../repositories/credential.repository.js';
import * as roleRepo from '../repositories/role.repository.js';
import { assignUserProfiles } from './profile.service.js';
import { hashPassword } from '../lib/password.js';
import { assertPasswordAllowed, applyLocalUserPassword } from './password-enforcement.service.js';
import { NotFoundError, ValidationError, ConflictError } from '../lib/app-error.js';
import { recordAudit } from './audit.service.js';
import { extractPaginatedRows } from '../lib/pagination.js';
import { parseEmailForAuth } from '../lib/email.js';
import {
  assertSeatAvailableForNewAssignment,
  adjustSeatsAfterRoleChange,
  getUserRoleIds,
  releaseSeatOnUserDelete,
} from './license/license-enforcement.service.js';
import { assertSuperAdminRetention } from '../lib/platform-super-admin.js';
import { SUPER_ADMIN_ROLE_NAME } from '../lib/super-admin-sql.js';
import * as tbpamFacade from './integrations/tbpam/tbpam.facade.js';

export async function listUsers(tenantId, filters) {
  const rows = await userRepo.listUsers(tenantId, filters);
  const { items, total } = extractPaginatedRows(rows);
  if (!items.length) return { items, total };

  const profileRows = await userRepo.getProfilesForUserIds(
    tenantId,
    items.map((u) => u.id)
  );
  const profilesByUserId = new Map();
  for (const row of profileRows) {
    const { user_id, ...profile } = row;
    if (!profilesByUserId.has(user_id)) profilesByUserId.set(user_id, []);
    profilesByUserId.get(user_id).push(profile);
  }

  const enriched = items.map((user) => {
    const profiles = profilesByUserId.get(user.id) || [];
    return {
      ...user,
      profiles,
      profileIds: profiles.map((p) => p.id),
    };
  });

  return { items: enriched, total };
}

async function assertUserVisible(tenantId, userId) {
  if (await userRepo.userHasNamedRole(userId, tenantId, SUPER_ADMIN_ROLE_NAME)) {
    throw new NotFoundError('User not found');
  }
}

export async function getUser(tenantId, userId) {
  const user = await userRepo.findById(tenantId, userId);
  if (!user) throw new NotFoundError('User not found');
  await assertUserVisible(tenantId, userId);

  const roles = await userRepo.getUserRoles(tenantId, userId);
  const groups = await userRepo.getUserGroups(tenantId, userId);
  const profiles = await userRepo.getUserProfiles(tenantId, userId);

  return {
    ...user,
    roles,
    groups,
    profiles,
    roleIds: roles.map((r) => r.id),
    profileIds: profiles.map((p) => p.id),
  };
}

function omitTenantIdField(data) {
  if (!data || typeof data !== 'object') return data;
  const { tenantId: _omit, ...rest } = data;
  return rest;
}

export async function createUser(tenantId, data, req) {
  let payload = omitTenantIdField(data);
  if (!payload.username || !payload.email) throw new ValidationError('username and email are required');
  if (!payload.password) throw new ValidationError('password is required for local users');

  const email = parseEmailForAuth(payload.email);
  if (!email) throw new ValidationError('email is invalid');
  payload = { ...payload, email };

  if (payload.roleIds !== undefined && !Array.isArray(payload.roleIds)) {
    throw new ValidationError('roleIds must be an array');
  }
  if (payload.profileIds !== undefined && !Array.isArray(payload.profileIds)) {
    throw new ValidationError('profileIds must be an array');
  }

  try {
    let created;
    await assertPasswordAllowed(tenantId, { ...payload, identity_source: 'local' }, payload.password);

    await withTransaction(async (client) => {
      created = await userRepo.createUser(tenantId, payload, client);
      await credentialRepo.createCredential(created.id, await hashPassword(payload.password), client);

      if (payload.roleIds?.length) {
        await assertSeatAvailableForNewAssignment(tenantId, payload.roleIds, client);
        await assignUserRoles(tenantId, created.id, payload.roleIds, req.user?.id, client);
      }
      if (payload.profileIds?.length) {
        await assignUserProfiles(tenantId, created.id, payload.profileIds, req.user?.id, client);
      }
    });

    await recordAudit({
      tenantId,
      eventType: 'USER_CREATED',
      targetUserId: created.id,
      resourceCode: 'user',
      actionCode: 'create',
    }, req);

    await tbpamFacade.onUserCreated({
      tenantId,
      user: created,
      password: payload.password,
      email: payload.email,
      skipPamSync: payload.skipPamSync === true,
      req,
    });

    return getUser(tenantId, created.id);
  } catch (err) {
    if (err.code === '23505') throw new ConflictError('Username or email already exists in this tenant or platform-wide');
    throw err;
  }
}

async function assignUserRoles(tenantId, userId, roleIds, assignedBy, client = null) {
  const uniqueRoleIds = [...new Set(roleIds)];
  const roles = await roleRepo.findRolesByIds(tenantId, uniqueRoleIds, client);
  if (roles.length !== uniqueRoleIds.length) {
    throw new ValidationError('One or more roleIds are invalid');
  }
  await roleRepo.setUserRoles(tenantId, userId, uniqueRoleIds, assignedBy, client);
}

export async function updateUser(tenantId, userId, data, req) {
  await assertUserVisible(tenantId, userId);
  const payload = omitTenantIdField(data);
  const { roleIds, profileIds, ...userFields } = payload;

  if (userFields.email != null) {
    const email = parseEmailForAuth(userFields.email);
    if (!email) throw new ValidationError('email is invalid');
    userFields.email = email;
  }

  if (roleIds !== undefined && !Array.isArray(roleIds)) {
    throw new ValidationError('roleIds must be an array');
  }
  if (profileIds !== undefined && !Array.isArray(profileIds)) {
    throw new ValidationError('profileIds must be an array');
  }

  let updated;
  try {
    await withTransaction(async (client) => {
      updated = await userRepo.updateUser(tenantId, userId, userFields, client);
      if (!updated) return;

      if (userFields.status === 'inactive') {
        await assertSuperAdminRetention(tenantId, userId, { nextUserStatus: 'inactive' }, client);
      }

      if (roleIds !== undefined) {
        await assertSuperAdminRetention(tenantId, userId, { nextRoleIds: roleIds }, client);
        const previousRoleIds = await getUserRoleIds(tenantId, userId, client);
        if (previousRoleIds.length === 0 && roleIds.length > 0) {
          await assertSeatAvailableForNewAssignment(tenantId, roleIds, client);
        } else if (previousRoleIds.length > 0) {
          await adjustSeatsAfterRoleChange(tenantId, userId, previousRoleIds, roleIds, client);
        }
        await assignUserRoles(tenantId, userId, roleIds, req.user?.id, client);
      }
      if (profileIds !== undefined) {
        await assignUserProfiles(tenantId, userId, profileIds, req.user?.id, client);
      }

      if (userFields.password) {
        const userForPolicy = updated || (await userRepo.findById(tenantId, userId));
        await applyLocalUserPassword(tenantId, userForPolicy, userFields.password, client);
      }
    });
  } catch (err) {
    if (err.code === '23505') {
      throw new ConflictError('Username or email already exists in this tenant or platform-wide');
    }
    throw err;
  }
  if (!updated) throw new NotFoundError('User not found');

  await recordAudit({
    tenantId,
    eventType: userFields.status ? 'USER_STATUS_CHANGED' : 'USER_UPDATED',
    targetUserId: userId,
    resourceCode: 'user',
    actionCode: 'update',
  }, req);

  if (userFields.password) {
    await tbpamFacade.onUserPasswordChanged({
      tenantId,
      user: updated,
      password: userFields.password,
      skipPamSync: payload.skipPamSync === true,
      req,
    });
  }
  if (userFields.status === 'inactive') {
    await tbpamFacade.onUserRemoved({
      tenantId,
      user: updated,
      skipPamSync: payload.skipPamSync === true,
      req,
    });
  }

  return getUser(tenantId, userId);
}

export async function deleteUser(tenantId, userId, req) {
  await assertUserVisible(tenantId, userId);
  const userBeforeDelete = await userRepo.findById(tenantId, userId);
  const roleIds = await getUserRoleIds(tenantId, userId);
  await withTransaction(async (client) => {
    await assertSuperAdminRetention(tenantId, userId, { deleting: true }, client);
    const deleted = await userRepo.softDeleteUser(tenantId, userId, client);
    if (!deleted) throw new NotFoundError('User not found');
    // Intent: deleting a user frees the seat their roles consumed.
    await releaseSeatOnUserDelete(tenantId, roleIds, client);
  });

  await recordAudit({
    tenantId,
    eventType: 'USER_DELETED',
    targetUserId: userId,
    resourceCode: 'user',
    actionCode: 'delete',
  }, req);

  if (userBeforeDelete) {
    await tbpamFacade.onUserRemoved({
      tenantId,
      user: userBeforeDelete,
      skipPamSync: false,
      req,
    });
  }
}
