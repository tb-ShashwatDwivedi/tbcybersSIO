import {
  validateLdapProviderInput,
  validateLdapTestConnectionInput,
} from '../lib/ldap/validate-provider-fields.js';
import { testLdapConnection } from '../lib/ldap/test-connection.js';
import { decryptSecret, encryptSecret } from '../lib/secret-crypto.js';
import { ValidationError, NotFoundError, ConflictError } from '../lib/app-error.js';
import * as authProviderRepo from '../repositories/auth-provider.repository.js';
import {
  reloadLdapRegistryFromDb,
  toPublicDbRow,
} from '../config/ldap-registry.js';
import { recordAudit } from './audit.service.js';
import {
  cascadeSoftDeleteProviderUsers,
  enqueueProviderSync,
  runSyncForProviderId,
} from './ldap-sync.service.js';

function buildConfigPayload(fields, existingEnc = null) {
  let bindPasswordEnc = existingEnc;
  if (fields.bindPassword != null && String(fields.bindPassword).length > 0) {
    bindPasswordEnc = encryptSecret(fields.bindPassword);
  }
  if (!bindPasswordEnc) {
    throw new ValidationError('bindPassword is required');
  }
  return {
    url: fields.url,
    bindDN: fields.bindDN,
    bindPasswordEnc,
    searchBase: fields.searchBase,
    userFilter: fields.userFilter,
    syncFilter: fields.syncFilter || null,
    authMode: fields.authMode,
    loginDomains: fields.loginDomains,
    userDomain: fields.userDomain,
    emailDomain: fields.emailDomain,
    tls: fields.tls,
    caFile: fields.caFile,
    connectTimeoutMs: fields.connectTimeoutMs,
    defaultRoleName: fields.defaultRoleName,
  };
}

async function assertNoDomainConflicts(domains, excludeProviderId = null) {
  const conflicts = await authProviderRepo.findLoginDomainConflicts(domains, excludeProviderId);
  if (conflicts.length) {
    throw new ConflictError(
      `loginDomain "${conflicts[0].domain}" already used by provider ${conflicts[0].configKey}`
    );
  }
}

export async function listProviders(tenantId) {
  const rows = await authProviderRepo.listLdapByTenant(tenantId);
  return { items: rows.map(toPublicDbRow) };
}

export async function getProvider(tenantId, providerId) {
  const row = await authProviderRepo.findLdapByIdForTenant(tenantId, providerId);
  if (!row) throw new NotFoundError('LDAP provider not found');
  return toPublicDbRow(row);
}

export async function createProvider(tenantId, body, req) {
  let fields;
  try {
    fields = validateLdapProviderInput(body, { requirePassword: true });
  } catch (err) {
    throw new ValidationError(err.message);
  }

  const existingKey = await authProviderRepo.findByConfigKey(fields.configKey);
  if (existingKey) {
    throw new ConflictError(`configKey "${fields.configKey}" already exists`);
  }

  await assertNoDomainConflicts(fields.loginDomains);

  const config = buildConfigPayload(fields);
  const row = await authProviderRepo.createLdapProvider({
    tenantId,
    name: fields.name,
    configKey: fields.configKey,
    config,
    isEnabled: fields.isEnabled,
  });

  await reloadLdapRegistryFromDb();
  enqueueProviderSync(row);

  await recordAudit({
    tenantId,
    eventType: 'LDAP_PROVIDER_CREATED',
    resourceCode: 'ldap',
    actionCode: 'create',
    reason: `LDAP provider ${fields.configKey} created`,
  }, req);

  return toPublicDbRow(row);
}

export async function updateProvider(tenantId, providerId, body, req) {
  const existing = await authProviderRepo.findLdapByIdForTenant(tenantId, providerId);
  if (!existing) throw new NotFoundError('LDAP provider not found');

  const merged = {
    configKey: existing.config_key,
    id: existing.config_key,
    name: body.name ?? existing.name,
    url: body.url ?? existing.config?.url,
    bindDN: body.bindDN ?? existing.config?.bindDN,
    bindPassword: body.bindPassword,
    searchBase: body.searchBase ?? existing.config?.searchBase,
    userFilter: body.userFilter ?? existing.config?.userFilter,
    authMode: body.authMode ?? existing.config?.authMode ?? 'direct',
    loginDomains: body.loginDomains ?? existing.config?.loginDomains,
    userDomain: body.userDomain !== undefined ? body.userDomain : existing.config?.userDomain,
    emailDomain: body.emailDomain !== undefined ? body.emailDomain : existing.config?.emailDomain,
    tls: body.tls ?? existing.config?.tls,
    caFile: body.caFile !== undefined ? body.caFile : existing.config?.caFile,
    connectTimeoutMs: body.connectTimeoutMs ?? existing.config?.connectTimeoutMs,
    defaultRoleName:
      body.defaultRoleName !== undefined ? body.defaultRoleName : existing.config?.defaultRoleName,
    syncFilter:
      body.syncFilter !== undefined ? body.syncFilter : existing.config?.syncFilter,
    isEnabled: body.isEnabled !== undefined ? body.isEnabled : existing.is_enabled,
  };

  let fields;
  try {
    fields = validateLdapProviderInput(merged, {
      requirePassword: !existing.config?.bindPasswordEnc,
    });
  } catch (err) {
    throw new ValidationError(err.message);
  }

  await assertNoDomainConflicts(fields.loginDomains, providerId);

  const config = buildConfigPayload(fields, existing.config?.bindPasswordEnc);
  const row = await authProviderRepo.updateLdapProvider(tenantId, providerId, {
    name: fields.name,
    config,
    isEnabled: fields.isEnabled,
  });

  await reloadLdapRegistryFromDb();

  const becameEnabled = fields.isEnabled && !existing.is_enabled;
  if (becameEnabled) {
    enqueueProviderSync(row);
  }

  await recordAudit({
    tenantId,
    eventType: 'LDAP_PROVIDER_UPDATED',
    resourceCode: 'ldap',
    actionCode: 'update',
    reason: `LDAP provider ${existing.config_key} updated`,
  }, req);

  return toPublicDbRow(row);
}

export async function deleteProvider(tenantId, providerId, req) {
  const existing = await authProviderRepo.findLdapByIdForTenant(tenantId, providerId);
  if (!existing) throw new NotFoundError('LDAP provider not found');

  await authProviderRepo.softDeleteLdapProvider(tenantId, providerId);
  const cascade = await cascadeSoftDeleteProviderUsers(tenantId, providerId);
  await reloadLdapRegistryFromDb();

  await recordAudit({
    tenantId,
    eventType: 'LDAP_PROVIDER_DELETED',
    resourceCode: 'ldap',
    actionCode: 'delete',
    reason: `LDAP provider ${existing.config_key} deleted; usersSoftDeleted=${cascade.users}`,
  }, req);
}

export async function syncProvider(tenantId, providerId, req) {
  const stats = await runSyncForProviderId(tenantId, providerId);
  await recordAudit({
    tenantId,
    eventType: 'LDAP_PROVIDER_SYNCED',
    resourceCode: 'ldap',
    actionCode: 'sync',
    reason: `LDAP provider sync ${JSON.stringify(stats)}`,
  }, req);
  return stats;
}

function runtimeFromTestFields(tenantId, fields) {
  return {
    id: 'test',
    tenantId,
    url: fields.url,
    bindDN: fields.bindDN,
    bindPassword: fields.bindPassword,
    searchBase: fields.searchBase,
    tls: fields.tls,
    caFile: fields.caFile,
    connectTimeoutMs: fields.connectTimeoutMs,
  };
}

export async function testConnectionFromBody(tenantId, body) {
  let fields;
  try {
    fields = validateLdapTestConnectionInput(body, { requirePassword: true });
  } catch (err) {
    throw new ValidationError(err.message);
  }
  if (!fields.bindPassword) {
    throw new ValidationError('bindPassword is required');
  }
  return testLdapConnection(runtimeFromTestFields(tenantId, fields));
}

export async function testConnectionForProvider(tenantId, providerId, body = {}) {
  const existing = await authProviderRepo.findLdapByIdForTenant(tenantId, providerId);
  if (!existing) throw new NotFoundError('LDAP provider not found');

  let bindPassword = body.bindPassword != null ? String(body.bindPassword) : '';
  if (!bindPassword && existing.config?.bindPasswordEnc) {
    try {
      bindPassword = decryptSecret(existing.config.bindPasswordEnc);
    } catch {
      throw new ValidationError('Stored bind password could not be decrypted');
    }
  }

  const merged = {
    url: body.url ?? existing.config?.url,
    bindDN: body.bindDN ?? existing.config?.bindDN,
    bindPassword,
    searchBase: body.searchBase ?? existing.config?.searchBase,
    tls: body.tls ?? existing.config?.tls,
    caFile: body.caFile !== undefined ? body.caFile : existing.config?.caFile,
    connectTimeoutMs: body.connectTimeoutMs ?? existing.config?.connectTimeoutMs,
  };

  let fields;
  try {
    fields = validateLdapTestConnectionInput(merged, {
      requirePassword: !existing.config?.bindPasswordEnc,
    });
  } catch (err) {
    throw new ValidationError(err.message);
  }

  if (!fields.bindPassword) {
    throw new ValidationError('bindPassword is required (none stored for this provider)');
  }

  return testLdapConnection(runtimeFromTestFields(tenantId, { ...fields, bindPassword: fields.bindPassword }));
}
