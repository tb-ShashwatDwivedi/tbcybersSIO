import { resolveScopedTenantId } from '../lib/tenant-scope.js';

/** Sets `req.scopedTenantId` from session or `tenantId` query/body (platform admin). */
export async function attachScopedTenant(req, _res, next) {
  try {
    req.scopedTenantId = await resolveScopedTenantId(req);
    next();
  } catch (err) {
    next(err);
  }
}

/** @deprecated use attachScopedTenant */
export const enforceTenantParam = attachScopedTenant;
