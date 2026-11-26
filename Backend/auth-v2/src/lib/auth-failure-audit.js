import * as tenantRepo from '../repositories/tenant.repository.js';
import { recordAudit } from '../services/audit.service.js';

let platformTenantIdPromise = null;

/** Platform tenant holds pre-auth failures when no user row exists (audit_logs.tenant_id is NOT NULL). */
export function resetPlatformTenantIdCache() {
  platformTenantIdPromise = null;
}

export async function getPlatformTenantId() {
  if (!platformTenantIdPromise) {
    const slug = process.env.PLATFORM_TENANT_SLUG || 'platform';
    platformTenantIdPromise = tenantRepo.findBySlug(slug).then((t) => t?.id ?? null);
  }
  return platformTenantIdPromise;
}

export async function recordAuthFailureAudit(
  req,
  { actionCode, reason, normalizedEmail, user = null, tenantId = null }
) {
  const tenantIdResolved =
    tenantId ?? user?.tenant_id ?? (await getPlatformTenantId());
  if (!tenantIdResolved) return;

  await recordAudit(
    {
      tenantId: tenantIdResolved,
      eventType: 'AUTHENTICATION_FAILURE',
      actorUserId: user?.id ?? null,
      reason,
      resourceCode: 'auth',
      actionCode,
      contextSnapshot: normalizedEmail ? { actorEmail: normalizedEmail } : null,
    },
    req
  );
}