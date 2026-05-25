/**
 * LDAP configuration loaded exclusively from environment variables.
 */

const logger = require('../utils/logger');

let cachedConfig = null;

const parseBoolean = (value, defaultValue = false) => {
  if (value == null || String(value).trim() === '') return defaultValue;
  const normalized = String(value).trim().toLowerCase();
  return normalized === 'true' || normalized === '1' || normalized === 'yes';
};

const parsePositiveInt = (value, fallback) => {
  const parsed = parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const parseRoleMapping = () => {
  const raw = process.env.LDAP_ROLE_MAPPING;
  if (!raw || !String(raw).trim()) return {};
  try {
    const mapping = JSON.parse(raw);
    if (mapping && typeof mapping === 'object' && !Array.isArray(mapping)) {
      return mapping;
    }
    throw new Error('LDAP_ROLE_MAPPING must be a JSON object');
  } catch (error) {
    logger.error('Invalid LDAP_ROLE_MAPPING JSON', { error: error.message });
    return {};
  }
};

/**
 * Role priority for highest-privilege resolution (lower index = higher privilege).
 * Override via LDAP_ROLE_PRIORITY as comma-separated platform role names.
 */
const parseRolePriority = () => {
  const raw = process.env.LDAP_ROLE_PRIORITY;
  if (raw && String(raw).trim()) {
    return String(raw)
      .split(',')
      .map((r) => r.trim())
      .filter(Boolean);
  }
  return [
    'super_admin',
    'admin',
    'Admin',
    'SOC Manager',
    'L2 Analyst',
    'L1 Analyst',
    'user'
  ];
};

const normalizeAuthMode = (raw) => {
  const mode = String(raw || 'service').trim().toLowerCase();
  return mode === 'direct' ? 'direct' : 'service';
};

const getLdapConfig = () => {
  if (cachedConfig) return cachedConfig;

  const bindDn = (process.env.LDAP_BIND_DN || '').trim();
  const bindUpn = (process.env.LDAP_BIND_UPN || '').trim();
  const authMode = normalizeAuthMode(process.env.LDAP_AUTH_MODE);
  const userDomain = (process.env.LDAP_USER_DOMAIN || '').trim();
  const netbiosDomain = (process.env.LDAP_NETBIOS_DOMAIN || '').trim();

  cachedConfig = {
    authMode,
    url: process.env.LDAP_URL || '',
    bindDn,
    bindUpn,
    /** Resolved identity for ldapts bind(): UPN preferred when set */
    bindIdentity: bindUpn || bindDn,
    bindPassword:
      process.env.LDAP_BIND_PASSWORD || process.env.LDAP_PASSWORD || '',
    userDomain,
    netbiosDomain,
    baseDn: process.env.LDAP_BASE_DN || '',
    userSearchBase: process.env.LDAP_USER_SEARCH_BASE || '',
    groupSearchBase: process.env.LDAP_GROUP_SEARCH_BASE || '',
    userFilter: process.env.LDAP_USER_FILTER || '(sAMAccountName={{username}})',
    groupFilter: process.env.LDAP_GROUP_FILTER || '(objectClass=group)',
    userSyncFilter:
      process.env.LDAP_USER_SYNC_FILTER ||
      '(&(objectClass=user)(objectCategory=person))',
    groupSyncFilter: process.env.LDAP_GROUP_SYNC_FILTER || process.env.LDAP_GROUP_FILTER || '(objectClass=group)',
    timeoutMs: parsePositiveInt(process.env.LDAP_TIMEOUT, 5000),
    tlsRejectUnauthorized: parseBoolean(process.env.LDAP_SSL_VALIDATE, true),
    defaultRole: (process.env.LDAP_DEFAULT_ROLE || 'user').trim(),
    /** When false, all AD users receive defaultRole (ignores LDAP_ROLE_MAPPING). */
    useGroupRoleMapping: parseBoolean(process.env.LDAP_USE_GROUP_ROLE_MAPPING, false),
    emailDomain:
      (process.env.LDAP_EMAIL_DOMAIN || process.env.LDAP_USER_DOMAIN || '').trim(),
    roleMapping: parseRoleMapping(),
    rolePriority: parseRolePriority()
  };

  return cachedConfig;
};

const resetLdapConfigCache = () => {
  cachedConfig = null;
};

/**
 * Build AD bind identity for end-user login (direct mode).
 */
const buildUserBindIdentity = (username, cfg = getLdapConfig()) => {
  const name = String(username || '').trim();
  if (!name) return null;
  if (name.includes('@')) return name;
  if (cfg.userDomain) return `${name}@${cfg.userDomain}`;
  if (cfg.netbiosDomain) return `${cfg.netbiosDomain}\\${name}`;
  return null;
};

const isLdapServiceConfigured = () => {
  const cfg = getLdapConfig();
  return Boolean(cfg.url && cfg.bindIdentity && cfg.bindPassword);
};

/** Login can use service account or direct user bind */
const isLdapAuthConfigured = () => {
  const cfg = getLdapConfig();
  if (!cfg.url || !cfg.baseDn || !cfg.userSearchBase) return false;

  if (cfg.authMode === 'direct') {
    return Boolean(cfg.userDomain || cfg.netbiosDomain);
  }

  return isLdapServiceConfigured();
};

/** Backward-compatible alias */
const isLdapConfigured = () => isLdapAuthConfigured();

const assertLdapAuthConfigured = () => {
  const cfg = getLdapConfig();
  const missing = [];
  if (!cfg.url) missing.push('LDAP_URL');
  if (!cfg.baseDn) missing.push('LDAP_BASE_DN');
  if (!cfg.userSearchBase) missing.push('LDAP_USER_SEARCH_BASE');

  if (cfg.authMode === 'direct') {
    if (!cfg.userDomain && !cfg.netbiosDomain) {
      missing.push('LDAP_USER_DOMAIN or LDAP_NETBIOS_DOMAIN');
    }
  } else {
    if (!cfg.bindIdentity) missing.push('LDAP_BIND_DN or LDAP_BIND_UPN');
    if (!cfg.bindPassword) missing.push('LDAP_BIND_PASSWORD');
  }

  if (missing.length) {
    const err = new Error(`LDAP is not configured. Missing: ${missing.join(', ')}`);
    err.status = 503;
    throw err;
  }
  return cfg;
};

/** Sync requires a service account */
const assertLdapConfigured = () => {
  const cfg = assertLdapAuthConfigured();
  if (!isLdapServiceConfigured()) {
    const err = new Error(
      'LDAP sync requires LDAP_BIND_DN (or LDAP_BIND_UPN) and LDAP_BIND_PASSWORD'
    );
    err.status = 503;
    throw err;
  }
  return cfg;
};

module.exports = {
  getLdapConfig,
  buildUserBindIdentity,
  assertLdapConfigured,
  assertLdapAuthConfigured,
  isLdapConfigured,
  isLdapAuthConfigured,
  isLdapServiceConfigured,
  resetLdapConfigCache
};
