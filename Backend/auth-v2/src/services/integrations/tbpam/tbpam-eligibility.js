import * as licenseRepo from '../../../repositories/license.repository.js';
import { isWithinLicenseWindow } from '../../../lib/license-dates.js';
import { isTbpamPeerConfigured, resolveTbpamBaseUrl } from './tbpam.config.js';
import { tbpamDebug } from './tbpam-sync-logger.js';

const TBPAM_PRODUCT_CODE = 'tbpam';

export function defaultPamUsername(user) {
  const u = String(user?.username || '').trim();
  if (u) return u;
  const email = String(user?.email || '').trim();
  if (email.includes('@')) return email.split('@')[0];
  return email || 'user';
}

export async function tenantHasTbpamLicense(tenantId) {
  const license = await licenseRepo.getActiveProductLicenseByCode(tenantId, TBPAM_PRODUCT_CODE);
  if (!license) return false;
  return isWithinLicenseWindow(license);
}

/** Why integration may be skipped — for logs and tbpam_identities.last_error. */
export async function getTbpamEligibility(tenantId) {
  if (!isTbpamPeerConfigured()) {
    return {
      ok: false,
      peerConfigured: false,
      hasLicense: false,
      reason: 'TBPAM_SERVICE_URL is not configured on auth-v2',
    };
  }
  const hasLicense = await tenantHasTbpamLicense(tenantId);
  if (!hasLicense) {
    return {
      ok: false,
      peerConfigured: true,
      hasLicense: false,
      baseUrl: resolveTbpamBaseUrl(),
      reason: 'Tenant has no active tbPAM product license',
    };
  }
  return {
    ok: true,
    peerConfigured: true,
    hasLicense: true,
    baseUrl: resolveTbpamBaseUrl(),
    reason: null,
  };
}

export async function shouldIntegrateTbpam(tenantId) {
  const elig = await getTbpamEligibility(tenantId);
  if (!elig.ok) {
    tbpamDebug('Integration skipped for tenant', {
      tenantId,
      reason: elig.reason,
    });
  }
  return elig.ok;
}