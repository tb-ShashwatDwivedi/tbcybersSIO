import { resolveUserPermissions, userHasSuperAdminRole } from './permission.service.js';
import { recordAudit } from './audit.service.js';
import { ValidationError } from '../lib/app-error.js';

export async function authorize(req, { product, resource, action, resourceInstanceId }) {
  if (!product || !resource || !action) {
    throw new ValidationError('product, resource and action are required');
  }

  const permissionKey = `${product}.${resource}.${action}`;
  const permissions = await resolveUserPermissions(req.user.id, req.tenantId);
  const isSuperAdmin = await userHasSuperAdminRole(req.user.id, req.tenantId);
  const allowed = isSuperAdmin || permissions.has(permissionKey);

  const decision = allowed ? 'ALLOW' : 'DENY';

  await recordAudit({
    tenantId: req.tenantId,
    eventType: allowed ? 'AUTHORIZATION_ALLOWED' : 'AUTHORIZATION_DENIED',
    actorUserId: req.user.id,
    productCode: product,
    resourceCode: resource,
    resourceInstanceId: resourceInstanceId || null,
    actionCode: action,
    permissionKey,
    decision,
    reason: allowed ? 'Permission granted' : 'Permission denied',
  }, req);

  return {
    decision,
    permissionKey,
    allowed,
    effectivePermissions: [...permissions],
  };
}
