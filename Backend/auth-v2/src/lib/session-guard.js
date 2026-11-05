import * as sessionRepo from '../repositories/session.repository.js';
import { getSessionPolicyForTenant } from '../services/session-policy.service.js';
import { getSessionPolicyFromTenantSettings, isSessionIdle } from './session-policy.js';
import { AppError } from './app-error.js';

/**
 * Idle timeout: revoke session and reject. Returns policy used.
 */
export async function assertSessionNotIdle(session, tenantSettings) {
  const policy = getSessionPolicyFromTenantSettings(tenantSettings);
  if (isSessionIdle(session.last_activity_at, policy.idleTimeoutSeconds)) {
    await sessionRepo.revokeSession(session.id, 'idle_timeout');
    throw new AppError('Session expired due to inactivity', 401, 'SESSION_IDLE');
  }
  return policy;
}

export async function prepareNewLoginSession(userId, tenantId, client = null, tenantSettings = undefined) {
  const policy = tenantSettings !== undefined
    ? getSessionPolicyFromTenantSettings(tenantSettings)
    : await getSessionPolicyForTenant(tenantId);
  await sessionRepo.enforceMaxConcurrentSessions(userId, policy.maxConcurrentSessions, client);
  return policy;
}
