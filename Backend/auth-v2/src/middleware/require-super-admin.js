import { ForbiddenError } from '../lib/app-error.js';
import { userHasSuperAdminRole } from '../services/permission.service.js';

/** Platform-only mutations (license writes, catalog seed, etc.) — SUPER_ADMIN in session tenant. */
export async function requireSuperAdmin(req, _res, next) {
  try {
    const ok = await userHasSuperAdminRole(req.user.id, req.tenantId);
    if (!ok) {
      throw new ForbiddenError('Super admin access required');
    }
    next();
  } catch (err) {
    next(err);
  }
}
