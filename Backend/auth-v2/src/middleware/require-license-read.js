import { ForbiddenError } from '../lib/app-error.js';
import { userHasSuperAdminRole, userHasTenantAdminRole } from '../services/permission.service.js';

/** Tenant admins may view licenses; mutations stay SUPER_ADMIN-only. */
export async function requireLicenseRead(req, _res, next) {
  try {
    const ok =
      (await userHasSuperAdminRole(req.user.id, req.tenantId)) ||
      (await userHasTenantAdminRole(req.user.id, req.tenantId));
    if (!ok) {
      throw new ForbiddenError('Tenant or super admin access required to view licenses');
    }
    next();
  } catch (err) {
    next(err);
  }
}