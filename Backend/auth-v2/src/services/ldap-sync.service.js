import { parseEmailForAuth } from '../lib/email.js';
import { searchDirectoryUsers } from '../lib/ldap/directory-search.js';
import { NotFoundError, ValidationError } from '../lib/app-error.js';
import { env } from '../config/env.js';
import { rowToRuntime } from '../config/ldap-registry.js';
import { logger } from '../logger/logger.js';
import * as authProviderRepo from '../repositories/auth-provider.repository.js';
import * as userRepo from '../repositories/user.repository.js';
import * as externalIdentityRepo from '../repositories/external-identity.repository.js';
import * as roleRepo from '../repositories/role.repository.js';
import * as permissionRepo from '../repositories/permission.repository.js';
import { CYBERSIO_PRODUCT_CODE } from '../config/constants.js';
import * as sessionRepo from '../repositories/session.repository.js';

const FORBIDDEN_DEFAULT_ROLES = new Set(['SUPER_ADMIN']);

const _syncInFlight = new Set();

function deriveEmail(ldapUser, provider, username) {
  if (ldapUser.email) {
    const normalized = parseEmailForAuth(ldapUser.email);
    if (normalized) return normalized;
  }
  const domain = provider.emailDomain || provider.loginDomains?.[0];
  if (!domain) return null;
  return parseEmailForAuth(`${username}@${domain}`);
}

async function ensureDefaultRole(tenantId, userId, roleName) {
  if (!roleName || FORBIDDEN_DEFAULT_ROLES.has(roleName)) return;
  const iamProduct = await permissionRepo.findProductByCode(CYBERSIO_PRODUCT_CODE);
  const role = await roleRepo.findByName(tenantId, roleName, iamProduct?.id);
  if (!role || role.status !== 'active') return;
  await roleRepo.assignUserRole(userId, role.id, null);
}

async function softDeleteUserIfOrphaned(tenantId, userId, providerId) {
  const other = await externalIdentityRepo.countOtherActiveLdapIdentities(userId, providerId);
  if (other > 0) return false;
  const user = await userRepo.findById(tenantId, userId);
  if (!user || user.identity_source !== 'ldap') return false;
  await userRepo.softDeleteUser(tenantId, userId);
  await sessionRepo.revokeAllActiveSessionsForUser(userId, 'ldap_sync_removed');
  return true;
}

/**
 * Upsert one directory user into tenant DB.
 * @returns {'created'|'updated'|'skipped'}
 */
export async function upsertSyncedUser(provider, dbProviderId, ldapUser) {
  const tenantId = provider.tenantId;
  const username = ldapUser.username;
  if (!username) return 'skipped';

  const email = deriveEmail(ldapUser, provider, username);
  if (!email) {
    logger.warn('LDAP sync skip: cannot derive email', {
      configKey: provider.id,
      username,
    });
    return 'skipped';
  }

  let identity = await externalIdentityRepo.findByProviderSubjectAny(
    dbProviderId,
    ldapUser.externalSubject
  );

  let user = null;
  let isNew = false;

  if (identity) {
    user = await userRepo.findByIdAny(tenantId, identity.user_id);
    if (user?.deleted_at) {
      user = await userRepo.reviveAndUpdateUser(tenantId, user.id, {
        username,
        email,
        displayName: ldapUser.displayName,
        organization: ldapUser.organization,
      });
    } else if (user) {
      // email conflict with a different active user
      const emailOwner = await userRepo.findByEmail(email);
      if (emailOwner && emailOwner.id !== user.id) {
        logger.warn('LDAP sync skip: email owned by another user', {
          email,
          configKey: provider.id,
          username,
        });
        return 'skipped';
      }
      user = await userRepo.updateUser(tenantId, user.id, {
        username,
        email,
        displayName: ldapUser.displayName,
        organization: ldapUser.organization,
        status: 'active',
      });
    } else {
      identity = null;
    }
  }

  if (!identity) {
    const emailOwner = await userRepo.findByEmail(email);
    if (emailOwner) {
      if (emailOwner.tenant_id !== tenantId || emailOwner.identity_source !== 'ldap') {
        logger.warn('LDAP sync skip: email conflict', {
          email,
          configKey: provider.id,
          username,
        });
        return 'skipped';
      }
      user = emailOwner;
    } else {
      const usernameTaken = await userRepo.findByUsername(tenantId, username);
      if (usernameTaken) {
        logger.warn('LDAP sync skip: username conflict', {
          username,
          configKey: provider.id,
        });
        return 'skipped';
      }
      try {
        user = await userRepo.createUser(tenantId, {
          username,
          email,
          displayName: ldapUser.displayName,
          organization: ldapUser.organization,
          status: 'active',
          identitySource: 'ldap',
        });
        isNew = true;
      } catch (err) {
        if (err.code === '23505') {
          logger.warn('LDAP sync skip: unique constraint', {
            username,
            email,
            configKey: provider.id,
          });
          return 'skipped';
        }
        throw err;
      }
    }
  }

  await externalIdentityRepo.upsertLdapIdentity({
    userId: user.id,
    providerId: dbProviderId,
    externalSubject: ldapUser.externalSubject,
    externalUsername: username,
    externalEmail: email,
    externalDn: ldapUser.dn,
    externalStatus: 'active',
    externalGroups: ldapUser.groups,
    externalAttributes: ldapUser.attributes,
  });

  if (isNew) {
    await ensureDefaultRole(
      tenantId,
      user.id,
      provider.defaultRoleName || env.ldapDefaultRoleName || null
    );
  }

  return isNew ? 'created' : 'updated';
}

export async function runSyncForProvider(dbProviderRow) {
  const provider = rowToRuntime(dbProviderRow);
  if (!provider || !provider.bindPassword) {
    throw new ValidationError('LDAP provider credentials unavailable');
  }

  const dbProviderId = dbProviderRow.id;
  if (_syncInFlight.has(dbProviderId)) {
    logger.info('LDAP sync already in progress, skipping', { configKey: provider.id });
    return { skipped: true, reason: 'in_flight' };
  }

  _syncInFlight.add(dbProviderId);
  const stats = { created: 0, updated: 0, skipped: 0, removed: 0, searched: 0 };

  try {
    const profiles = await searchDirectoryUsers(provider);
    stats.searched = profiles.length;
    const seenSubjects = [];

    for (const ldapUser of profiles) {
      seenSubjects.push(ldapUser.externalSubject);
      const result = await upsertSyncedUser(provider, dbProviderId, ldapUser);
      if (result === 'created') stats.created += 1;
      else if (result === 'updated') stats.updated += 1;
      else stats.skipped += 1;
    }

    const stale = await externalIdentityRepo.softDeleteIdentitiesNotInSubjects(
      dbProviderId,
      seenSubjects
    );
    for (const row of stale) {
      const removed = await softDeleteUserIfOrphaned(
        provider.tenantId,
        row.user_id,
        dbProviderId
      );
      if (removed) stats.removed += 1;
    }

    logger.info('LDAP sync completed', {
      configKey: provider.id,
      tenantId: provider.tenantId,
      ...stats,
    });
    return stats;
  } finally {
    _syncInFlight.delete(dbProviderId);
  }
}

export async function runSyncForProviderId(tenantId, providerId) {
  const row = await authProviderRepo.findLdapByIdForTenant(tenantId, providerId);
  if (!row) throw new NotFoundError('LDAP provider not found');
  if (!row.is_enabled) {
    throw new ValidationError('LDAP provider is disabled');
  }
  return runSyncForProvider(row);
}

export async function runSyncAllEnabled() {
  const rows = await authProviderRepo.listAllEnabledLdap();
  const results = [];
  for (const row of rows) {
    try {
      const stats = await runSyncForProvider(row);
      results.push({ providerId: row.id, configKey: row.config_key, ...stats });
    } catch (err) {
      logger.error('LDAP sync failed for provider', {
        providerId: row.id,
        configKey: row.config_key,
        error: err.message,
      });
      results.push({
        providerId: row.id,
        configKey: row.config_key,
        error: err.message,
      });
    }
  }
  return results;
}

/** Soft-delete all LDAP users tied solely to this provider. */
export async function cascadeSoftDeleteProviderUsers(tenantId, providerId) {
  const identities = await externalIdentityRepo.softDeleteAllIdentitiesForProvider(providerId);
  let removed = 0;
  for (const row of identities) {
    const ok = await softDeleteUserIfOrphaned(tenantId, row.user_id, providerId);
    if (ok) removed += 1;
  }
  return { identities: identities.length, users: removed };
}

/** Fire-and-forget sync; never throws to caller. */
export function enqueueProviderSync(dbProviderRow) {
  if (!dbProviderRow?.is_enabled) return;
  setImmediate(() => {
    runSyncForProvider(dbProviderRow).catch((err) => {
      logger.error('Background LDAP sync failed', {
        providerId: dbProviderRow.id,
        error: err.message,
      });
    });
  });
}

let _intervalHandle = null;

export function startLdapSyncScheduler() {
  const intervalMs = Number.isFinite(env.ldapSyncIntervalMs)
    ? env.ldapSyncIntervalMs
    : parseInt(process.env.LDAP_SYNC_INTERVAL_MS || '900000', 10);
  if (!Number.isFinite(intervalMs) || intervalMs < 60000) {
    logger.warn('LDAP sync scheduler disabled: interval must be >= 60000', { intervalMs });
    return;
  }

  if (_intervalHandle) clearInterval(_intervalHandle);

  const onBoot = env.ldapSyncOnBoot !== false;
  if (onBoot) {
    setImmediate(() => {
      runSyncAllEnabled().catch((err) => {
        logger.error('LDAP sync on boot failed', { error: err.message });
      });
    });
  }

  _intervalHandle = setInterval(() => {
    runSyncAllEnabled().catch((err) => {
      logger.error('Periodic LDAP sync failed', { error: err.message });
    });
  }, intervalMs);
  if (typeof _intervalHandle.unref === 'function') _intervalHandle.unref();

  logger.info('LDAP sync scheduler started', { intervalMs, onBoot });
}

export function stopLdapSyncScheduler() {
  if (_intervalHandle) {
    clearInterval(_intervalHandle);
    _intervalHandle = null;
  }
}

/** Test helper */
export function clearSyncInFlightForTests() {
  _syncInFlight.clear();
}
