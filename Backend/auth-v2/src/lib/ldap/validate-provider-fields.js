import { normalizeProviderTls } from './normalize-tls.js';

const ALLOWED_AUTH_MODES = new Set(['direct']);
const ALLOWED_TLS = new Set(['none', 'ldaps', 'starttls']);

export function requireString(obj, key, label = key) {
  const v = obj[key];
  if (v == null || typeof v !== 'string' || !v.trim()) {
    throw new Error(`Missing required field: ${label}`);
  }
  return v.trim();
}

export function parseLdapUrl(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error('url must be a valid ldap:// or ldaps:// URL');
  }
  if (parsed.protocol !== 'ldap:' && parsed.protocol !== 'ldaps:') {
    throw new Error('url must use ldap:// or ldaps://');
  }
  return url.trim();
}

export function normalizeLoginDomains(domains) {
  if (!Array.isArray(domains) || domains.length === 0) {
    throw new Error('loginDomains must be a non-empty array');
  }
  const out = domains.map((d) => {
    if (typeof d !== 'string' || !d.trim()) {
      throw new Error('loginDomains entries must be non-empty strings');
    }
    return d.trim().toLowerCase();
  });
  if (new Set(out).size !== out.length) {
    throw new Error('loginDomains contains duplicates');
  }
  return out;
}

/**
 * Validate create/update body fields (not secrets encryption).
 * @param {object} body
 * @param {{ requirePassword?: boolean }} opts
 */
export function validateLdapProviderInput(body, opts = { requirePassword: true }) {
  const id = body.configKey != null ? String(body.configKey).trim() : body.id != null ? String(body.id).trim() : null;
  if (!id || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}$/.test(id)) {
    throw new Error('configKey must be 1-100 chars: alphanumeric, underscore, hyphen');
  }

  const name = requireString(body, 'name');
  const url = parseLdapUrl(requireString(body, 'url'));
  const bindDN = requireString(body, 'bindDN');
  if (opts.requirePassword) {
    requireString(body, 'bindPassword');
  } else if (body.bindPassword != null && String(body.bindPassword).trim() === '') {
    throw new Error('bindPassword cannot be empty string; omit to keep existing');
  }

  const searchBase = requireString(body, 'searchBase');
  const userFilter = requireString(body, 'userFilter');
  if (!userFilter.includes('{{username}}')) {
    throw new Error('userFilter must include {{username}} placeholder');
  }

  const authMode = requireString(body, 'authMode').toLowerCase();
  if (!ALLOWED_AUTH_MODES.has(authMode)) {
    throw new Error(`authMode must be one of: ${[...ALLOWED_AUTH_MODES].join(', ')}`);
  }

  const loginDomains = normalizeLoginDomains(body.loginDomains);

  let tls = body.tls != null ? String(body.tls).toLowerCase() : url.startsWith('ldaps:') ? 'ldaps' : 'none';
  if (!ALLOWED_TLS.has(tls)) {
    throw new Error(`tls must be one of: ${[...ALLOWED_TLS].join(', ')}`);
  }
  tls = normalizeProviderTls(url, tls);
  if (url.startsWith('ldap:') && body.tls === 'ldaps') {
    throw new Error('tls "ldaps" requires an ldaps:// URL; use "none" or "starttls" for ldap://');
  }

  const connectTimeoutMs = parseInt(body.connectTimeoutMs ?? '10000', 10);
  if (!Number.isFinite(connectTimeoutMs) || connectTimeoutMs < 1000) {
    throw new Error('connectTimeoutMs must be >= 1000');
  }

  return {
    configKey: id,
    name,
    url,
    bindDN,
    bindPassword: body.bindPassword != null ? String(body.bindPassword) : undefined,
    searchBase,
    userFilter,
    authMode,
    loginDomains,
    userDomain: body.userDomain ? String(body.userDomain).trim().toLowerCase() : null,
    emailDomain: body.emailDomain ? String(body.emailDomain).trim().toLowerCase() : null,
    tls,
    caFile: body.caFile ? String(body.caFile).trim() : null,
    connectTimeoutMs,
    defaultRoleName: body.defaultRoleName ? String(body.defaultRoleName).trim() : null,
    syncFilter: body.syncFilter ? String(body.syncFilter).trim() : null,
    isEnabled: body.isEnabled !== false,
  };
}

/** Fields required to test bind + search base (no loginDomains). */
export function validateLdapTestConnectionInput(body, opts = { requirePassword: true }) {
  const url = parseLdapUrl(requireString(body, 'url'));
  const bindDN = requireString(body, 'bindDN');
  if (opts.requirePassword) {
    requireString(body, 'bindPassword');
  } else if (body.bindPassword != null && String(body.bindPassword).trim() === '') {
    throw new Error('bindPassword cannot be empty string; omit to use stored password');
  }
  const searchBase = requireString(body, 'searchBase');

  let tls = body.tls != null ? String(body.tls).toLowerCase() : url.startsWith('ldaps:') ? 'ldaps' : 'none';
  if (!ALLOWED_TLS.has(tls)) {
    throw new Error(`tls must be one of: ${[...ALLOWED_TLS].join(', ')}`);
  }
  if (url.startsWith('ldap:') && body.tls === 'ldaps') {
    throw new Error('tls "ldaps" requires an ldaps:// URL; use "none" or "starttls" for ldap://');
  }
  tls = normalizeProviderTls(url, tls);

  const connectTimeoutMs = parseInt(body.connectTimeoutMs ?? '10000', 10);
  if (!Number.isFinite(connectTimeoutMs) || connectTimeoutMs < 1000) {
    throw new Error('connectTimeoutMs must be >= 1000');
  }

  return {
    url,
    bindDN,
    bindPassword: body.bindPassword != null ? String(body.bindPassword) : undefined,
    searchBase,
    tls,
    caFile: body.caFile ? String(body.caFile).trim() : null,
    connectTimeoutMs,
  };
}
