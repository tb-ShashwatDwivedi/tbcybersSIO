import * as tenantRepo from '../repositories/tenant.repository.js';
import { getSessionPolicyFromTenantSettings } from '../lib/session-policy.js';

export async function getSessionPolicyForTenant(tenantId) {
  const tenant = await tenantRepo.findById(tenantId);
  return getSessionPolicyFromTenantSettings(tenant?.settings);
}
