import * as tenantRepo from '../repositories/tenant.repository.js';
import { query } from '../database/pool.js';
import { env } from '../config/env.js';
import { NotFoundError, ValidationError } from '../lib/app-error.js';
import { recordAudit } from './audit.service.js';
import {
  getDefaultPasswordPolicy,
  getInitialPasswordSettingsForTenant,
  getPasswordPolicyFromTenantSettings,
  mergePasswordPolicySettings,
} from '../lib/password-policy.js';

const SCHEMA = env.pgSchema;

function validatePolicyPatch(patch) {
  if (!patch || typeof patch !== 'object') {
    throw new ValidationError('Request body must be an object');
  }
  const { complexity, rotation } = patch;
  if (complexity?.min_length != null) {
    const n = parseInt(complexity.min_length, 10);
    if (!Number.isFinite(n) || n < 8 || n > 128) {
      throw new ValidationError('complexity.min_length must be between 8 and 128');
    }
  }
  if (complexity?.history_count != null) {
    const n = parseInt(complexity.history_count, 10);
    if (!Number.isFinite(n) || n < 0 || n > 24) {
      throw new ValidationError('complexity.history_count must be between 0 and 24');
    }
  }
  if (rotation?.max_age_days != null) {
    const n = parseInt(rotation.max_age_days, 10);
    if (!Number.isFinite(n) || n < 1 || n > 3650) {
      throw new ValidationError('rotation.max_age_days must be between 1 and 3650');
    }
  }
  if (rotation?.warn_before_days != null) {
    const n = parseInt(rotation.warn_before_days, 10);
    if (!Number.isFinite(n) || n < 0 || n > 90) {
      throw new ValidationError('rotation.warn_before_days must be between 0 and 90');
    }
  }
}

export async function getTenantPasswordPolicy(tenantId) {
  const tenant = await tenantRepo.findById(tenantId);
  if (!tenant) throw new NotFoundError('Tenant not found');
  const effective = getPasswordPolicyFromTenantSettings(tenant.settings);
  return {
    effective,
    defaults: getDefaultPasswordPolicy(),
    stored: tenant.settings?.password ?? null,
  };
}

export async function updateTenantPasswordPolicy(tenantId, patch, req) {
  validatePolicyPatch(patch);
  const tenant = await tenantRepo.findById(tenantId);
  if (!tenant) throw new NotFoundError('Tenant not found');

  const settings =
    tenant.settings && typeof tenant.settings === 'object' ? { ...tenant.settings } : {};
  const currentPassword =
    settings.password && typeof settings.password === 'object' ? settings.password : {};
  settings.password = mergePasswordPolicySettings(currentPassword, patch);

  const updated = await tenantRepo.updateTenant(tenantId, { settings });
  if (!updated) throw new NotFoundError('Tenant not found');

  await recordAudit({
    tenantId,
    eventType: 'PASSWORD_POLICY_UPDATED',
    resourceCode: 'policy',
    actionCode: 'update',
  }, req);

  return getTenantPasswordPolicy(tenantId);
}

/** Ensures every tenant has settings.password persisted (not .env). */
export async function backfillTenantPasswordSettings() {
  const initial = getInitialPasswordSettingsForTenant();
  await query(
    `UPDATE ${SCHEMA}.tenants
     SET settings = jsonb_set(COALESCE(settings, '{}'::jsonb), '{password}', $1::jsonb, true),
         updated_at = now()
     WHERE deleted_at IS NULL
       AND (
         settings IS NULL
         OR NOT (settings ? 'password')
         OR jsonb_typeof(settings->'password') IS DISTINCT FROM 'object'
       )`,
    [JSON.stringify(initial)],
    { isWrite: true }
  );
}
