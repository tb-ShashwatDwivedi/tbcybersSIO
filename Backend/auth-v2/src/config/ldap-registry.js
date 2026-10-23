import { decryptSecret } from '../lib/secret-crypto.js';
import { normalizeProviderTls } from '../lib/ldap/normalize-tls.js';
import * as authProviderRepo from '../repositories/auth-provider.repository.js';
import { logger } from '../logger/logger.js';

/** Runtime LDAP providers loaded from DB (includes decrypted bindPassword in memory only). */
let _providers = [];
let _byConfigKey = new Map();
let _byDbId = new Map();
let _byDomain = new Map();
let _initialized = false;

export function rowToRuntime(row) {
  const cfg = row.config || {};
  let bindPassword = '';
  if (cfg.bindPasswordEnc) {
    try {
      bindPassword = decryptSecret(cfg.bindPasswordEnc);
    } catch (err) {
      logger.error('Failed to decrypt LDAP bind password', {
        configKey: row.config_key,
        error: err.message,
      });
      return null;
    }
  }
  return {
    id: row.config_key,
    dbProviderId: row.id,
    name: row.name,
    url: cfg.url,
    bindDN: cfg.bindDN,
    bindPassword,
    searchBase: cfg.searchBase,
    userFilter: cfg.userFilter,
    syncFilter: cfg.syncFilter || null,
    authMode: cfg.authMode || 'direct',
    loginDomains: cfg.loginDomains || [],
    userDomain: cfg.userDomain || null,
    emailDomain: cfg.emailDomain || null,
    tls: normalizeProviderTls(cfg.url, cfg.tls || 'none'),
    caFile: cfg.caFile || null,
    connectTimeoutMs: cfg.connectTimeoutMs || 10000,
    defaultRoleName: cfg.defaultRoleName || null,
    tenantId: row.tenant_id,
    isEnabled: row.is_enabled,
  };
}

function rebuildIndexes(providers) {
  _providers = providers;
  _byConfigKey = new Map();
  _byDbId = new Map();
  _byDomain = new Map();
  for (const p of providers) {
    _byConfigKey.set(p.id, p);
    _byDbId.set(p.dbProviderId, p);
    for (const d of p.loginDomains || []) {
      _byDomain.set(String(d).toLowerCase(), p);
    }
  }
  _initialized = true;
}

export async function reloadLdapRegistryFromDb() {
  const rows = await authProviderRepo.listAllEnabledLdap();
  const providers = [];
  for (const row of rows) {
    if (!row.config_key) continue;
    const runtime = rowToRuntime(row);
    if (runtime && runtime.url && runtime.bindDN && runtime.bindPassword) {
      providers.push(runtime);
    } else if (runtime) {
      logger.warn('Skipping LDAP provider missing credentials or url', {
        configKey: row.config_key,
      });
    }
  }
  rebuildIndexes(providers);
  logger.info('LDAP registry loaded from database', { count: providers.length });
  return providers;
}

export function isLdapEnabled() {
  return _initialized && _providers.length > 0;
}

export function getLdapProviders() {
  return _providers;
}

export function resolveProviderById(id) {
  if (!id) return null;
  const key = String(id);
  return _byConfigKey.get(key) || _byDbId.get(key) || null;
}

export function resolveProviderByLoginDomain(domain) {
  if (!domain) return null;
  return _byDomain.get(String(domain).trim().toLowerCase()) || null;
}

export function toPublicProvider(p) {
  return {
    id: p.id,
    dbProviderId: p.dbProviderId,
    name: p.name,
    url: p.url,
    searchBase: p.searchBase,
    authMode: p.authMode,
    loginDomains: [...(p.loginDomains || [])],
    tenantId: p.tenantId,
    userDomain: p.userDomain,
    emailDomain: p.emailDomain,
    tls: p.tls,
    defaultRoleName: p.defaultRoleName,
    isEnabled: p.isEnabled !== false,
  };
}

/** Safe API row from DB (no secrets) */
export function toPublicDbRow(row) {
  const cfg = row.config || {};
  return {
    id: row.id,
    configKey: row.config_key,
    name: row.name,
    tenantId: row.tenant_id,
    enabled: row.is_enabled,
    url: cfg.url,
    bindDN: cfg.bindDN,
    hasBindPassword: Boolean(cfg.bindPasswordEnc),
    searchBase: cfg.searchBase,
    userFilter: cfg.userFilter,
    authMode: cfg.authMode || 'direct',
    loginDomains: cfg.loginDomains || [],
    userDomain: cfg.userDomain || null,
    emailDomain: cfg.emailDomain || null,
    tls: cfg.tls || 'none',
    caFile: cfg.caFile || null,
    connectTimeoutMs: cfg.connectTimeoutMs || 10000,
    defaultRoleName: cfg.defaultRoleName || null,
    syncFilter: cfg.syncFilter || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function resetLdapRegistryForTests() {
  _providers = [];
  _byConfigKey = new Map();
  _byDbId = new Map();
  _byDomain = new Map();
  _initialized = false;
}

export function setLdapProvidersForTests(providers) {
  rebuildIndexes(
    providers.map((p) => ({
      ...p,
      dbProviderId: p.dbProviderId || p.id,
      id: p.id,
    }))
  );
}
