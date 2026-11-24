import { requireSuperAdmin } from './require-super-admin.js';

/** Catalog-wide ops: deployment service key or platform SUPER_ADMIN. */
export function requireSuperAdminOrServiceKey(req, res, next) {
  if (req.serviceKeyAuth) {
    return next();
  }
  return requireSuperAdmin(req, res, next);
}