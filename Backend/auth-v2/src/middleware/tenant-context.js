import { ForbiddenError } from '../lib/app-error.js';

export function enforceTenantParam(req, _res, next) {
  const requestedTenant = req.params.tenantId || req.body?.tenantId || req.query?.tenantId;
  if (requestedTenant && requestedTenant !== req.tenantId) {
    return next(new ForbiddenError('Cross-tenant access denied'));
  }
  next();
}
