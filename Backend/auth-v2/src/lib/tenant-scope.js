import { ForbiddenError, NotFoundError } from './app-error.js';
import { CYBERSIO_PRODUCT_CODE } from '../config/constants.js';
import { resolveUserPermissions } from '../services/permission.service.js';
import * as tenantRepo from '../repositories/tenant.repository.js';

const PLATFORM_TENANT_READ = `${CYBERSIO_PRODUCT_CODE}.tenant.read`;

/**
 * Resolves which tenant_id tenant-scoped IAM APIs should use.
 * Session tenant is default. Platform admins may pass tenantId (query/body) to operate in another tenant.
 */
export async function resolveScopedTenantId(req) {
  const sessionTenantId = req.tenantId;
  if (req.serviceKeyAuth) {
    // Intent: service-key role provision may target a customer tenant via body/query tenantId.
    const requested = req.query?.tenantId || req.body?.tenantId || null;
    if (requested && requested !== sessionTenantId) {
      const tenant = await tenantRepo.findById(requested);
      if (!tenant) throw new NotFoundError('Tenant not found');
      return requested;
    }
    return sessionTenantId;
  }
  const requested =
    req.query?.tenantId || req.body?.tenantId || req.params?.tenantId || null;

  if (!requested || requested === sessionTenantId) {
    return sessionTenantId;
  }

  const permissions = await resolveUserPermissions(req.user.id, sessionTenantId);
  if (!permissions.has(PLATFORM_TENANT_READ)) {
    throw new ForbiddenError('Cross-tenant access denied');
  }

  const tenant = await tenantRepo.findById(requested);
  if (!tenant) {
    throw new NotFoundError('Tenant not found');
  }

  return requested;
}

/** Tenant for IAM data ops after `attachScopedTenant` middleware. */
export function getScopedTenantId(req) {
  return req.scopedTenantId ?? req.tenantId;
}
