import * as tenantRepo from '../repositories/tenant.repository.js';
import * as credentialRepo from '../repositories/credential.repository.js';
import { hashPassword } from '../lib/password.js';
import {
  getPasswordPolicyFromTenantSettings,
  validatePasswordAgainstPolicy,
} from '../lib/password-policy.js';
import { ValidationError } from '../lib/app-error.js';

export async function getPolicyForTenant(tenantId) {
  const tenant = await tenantRepo.findById(tenantId);
  return getPasswordPolicyFromTenantSettings(tenant?.settings);
}

export async function assertPasswordAllowed(tenantId, user, plainPassword) {
  if (user?.identity_source && user.identity_source !== 'local') {
    return;
  }
  const policy = await getPolicyForTenant(tenantId);
  const credential = user?.id ? await credentialRepo.findByUserId(user.id) : null;
  const previousHashes = Array.isArray(credential?.previous_hashes)
    ? credential.previous_hashes
    : [];

  const result = await validatePasswordAgainstPolicy(plainPassword, policy, {
    username: user?.username,
    email: user?.email,
    previousHashes,
  });

  if (!result.ok) {
    throw new ValidationError(result.errors.join('; '));
  }
}

export async function applyLocalUserPassword(tenantId, user, plainPassword, client = null) {
  await assertPasswordAllowed(tenantId, user, plainPassword);
  const credential = await credentialRepo.findByUserId(user.id);
  const policy = await getPolicyForTenant(tenantId);
  const historyCount = policy.complexity.history_count ?? 0;
  const previousHash = credential?.password_hash ?? null;

  const passwordHash = await hashPassword(plainPassword);
  await credentialRepo.updatePassword(
    user.id,
    passwordHash,
    { previousHash, historyCount },
    client
  );
}
