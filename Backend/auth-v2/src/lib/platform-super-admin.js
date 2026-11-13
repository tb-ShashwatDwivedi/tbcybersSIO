import { ValidationError, NotFoundError } from './app-error.js';
import { findRolesByIds } from '../repositories/role.repository.js';
import { userHasNamedRole } from '../repositories/user.repository.js';
import { userHasSuperAdminRole } from '../services/permission.service.js';

const RESERVED_ROLE_NAMES = new Set(['SUPER_ADMIN']);

export function assertRoleNameNotReserved(name) {
  if (RESERVED_ROLE_NAMES.has(String(name ?? '').trim())) {
    throw new ValidationError('Role name is reserved');
  }
}

export async function assertRoleIdsExcludeSuperAdmin(tenantId, roleIds) {
  if (!roleIds?.length) return;
  const roles = await findRolesByIds(tenantId, roleIds);
  if (roles.some((role) => role.name === 'SUPER_ADMIN')) {
    throw new ValidationError('SUPER_ADMIN cannot be assigned through this API');
  }
}

/** Non–super-admins must not see platform SUPER_ADMIN users (return 404). */
export async function assertSuperAdminUserVisibleToActor(req, tenantId, targetUserId) {
  const targetIsSuper = await userHasNamedRole(targetUserId, tenantId, 'SUPER_ADMIN');
  if (!targetIsSuper) return;
  const actorIsSuper = await userHasSuperAdminRole(req.user?.id, req.tenantId);
  if (!actorIsSuper) {
    throw new NotFoundError('User not found');
  }
}
