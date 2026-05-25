const {
  assertLdapAuthConfigured,
  buildUserBindIdentity,
  getLdapConfig
} = require('../../ldap/config');
const {
  withLdapClient,
  withLdapUserClient,
  bindUser,
  searchEntries
} = require('../../ldap/connectionManager');
const { mapLdapEntryToUser } = require('../../ldap/attributeMapper');
const { resolveRolesFromMemberOf } = require('../../ldap/roleMapper');
const { buildUserSearchFilter } = require('../../utils/ldapFilter');
const { logLdapEvent } = require('./ldapAuditService');
const {
  provisionUserFromLdap,
  findUserByUsername,
  findUserByLdapDn,
  deactivateUser
} = require('./ldapProvisioningService');

const AUTH_ATTRS = [
  'dn',
  'sAMAccountName',
  'userPrincipalName',
  'cn',
  'mail',
  'proxyAddresses',
  'memberOf',
  'department',
  'title',
  'userAccountControl'
];

const mapEntryForLogin = (entry, loginUsername) => {
  const { emailDomain } = getLdapConfig();
  return mapLdapEntryToUser(entry, { loginUsername, emailDomain });
};

const USERNAME_PATTERN = /^[a-zA-Z0-9._@+-]{1,64}$/;

const validateUsername = (username) => {
  if (!username || typeof username !== 'string') {
    const err = new Error('Username is required');
    err.status = 400;
    throw err;
  }
  const trimmed = username.trim();
  if (!USERNAME_PATTERN.test(trimmed)) {
    const err = new Error('Username contains invalid characters');
    err.status = 400;
    throw err;
  }
  return trimmed;
};

const validatePassword = (password) => {
  if (!password || typeof password !== 'string' || !password.length) {
    const err = new Error('Password is required');
    err.status = 400;
    throw err;
  }
  if (password.length > 256) {
    const err = new Error('Password exceeds maximum length');
    err.status = 400;
    throw err;
  }
  return password;
};

/**
 * Search directory for user entry using service account.
 */
const findLdapUserEntry = async (username) => {
  const config = assertLdapAuthConfigured();
  const filter = buildUserSearchFilter(config.userFilter, username);

  const entries = await withLdapClient(async (client) => {
    return searchEntries(client, config.userSearchBase, filter, AUTH_ATTRS);
  });

  if (!entries.length) {
    const err = new Error('Invalid username or password');
    err.status = 401;
    throw err;
  }

  if (entries.length > 1) {
    const err = new Error('Multiple directory accounts match this username');
    err.status = 409;
    throw err;
  }

  return entries[0];
};

/**
 * Direct bind: authenticate as user@domain, then read their LDAP attributes.
 */
const findLdapUserEntryDirect = async (username, password) => {
  const config = assertLdapAuthConfigured();
  const bindIdentity = buildUserBindIdentity(username, config);

  if (!bindIdentity) {
    const err = new Error('LDAP direct auth requires LDAP_USER_DOMAIN or LDAP_NETBIOS_DOMAIN');
    err.status = 503;
    throw err;
  }

  const filter = buildUserSearchFilter(config.userFilter, username);

  const entries = await withLdapUserClient(bindIdentity, password, async (client) => {
    return searchEntries(client, config.userSearchBase, filter, AUTH_ATTRS);
  });

  if (!entries.length) {
    const err = new Error('Invalid username or password');
    err.status = 401;
    throw err;
  }

  if (entries.length > 1) {
    const err = new Error('Multiple directory accounts match this username');
    err.status = 409;
    throw err;
  }

  return entries[0];
};

const finalizeLdapLogin = async (entry, safeUsername) => {
  const ldapUser = mapEntryForLogin(entry, safeUsername);

  if (ldapUser.disabled) {
    const existing = ldapUser.ldap_dn
      ? await findUserByLdapDn(ldapUser.ldap_dn)
      : await findUserByUsername(safeUsername);
    if (existing) {
      await deactivateUser(existing.user_id, 'ldap_account_disabled');
    }
    const err = new Error('User account is disabled in directory');
    err.status = 403;
    logLdapEvent('warn', 'LDAP login rejected: account disabled', { username: safeUsername });
    throw err;
  }

  const { platformRole } = resolveRolesFromMemberOf(
    entry.memberof || entry.memberOf || ldapUser.groups
  );

  const user = await provisionUserFromLdap(ldapUser, platformRole);

  logLdapEvent('info', 'LDAP login successful', {
    userId: user.user_id,
    username: user.user_name,
    roles: user.roles,
    authMode: getLdapConfig().authMode
  });

  return user;
};

/**
 * Service-account mode: search with service bind, then verify user password.
 */
const authenticateLdapUserService = async (safeUsername, password) => {
  const entry = await findLdapUserEntry(safeUsername);
  const ldapUser = mapEntryForLogin(entry, safeUsername);

  if (!ldapUser.ldap_dn) {
    const err = new Error('LDAP user entry is missing distinguished name');
    err.status = 500;
    throw err;
  }

  try {
    await bindUser(ldapUser.ldap_dn, password);
  } catch (error) {
    logLdapEvent('warn', 'LDAP login failed: bind rejected', {
      username: safeUsername,
      ldapDn: ldapUser.ldap_dn
    });
    if (error.status === 401) throw error;
    const err = new Error('Invalid username or password');
    err.status = 401;
    throw err;
  }

  return finalizeLdapLogin(entry, safeUsername);
};

/**
 * Direct mode: bind as user UPN (no service account).
 */
const authenticateLdapUserDirect = async (safeUsername, password) => {
  const entry = await findLdapUserEntryDirect(safeUsername, password);
  return finalizeLdapLogin(entry, safeUsername);
};

/**
 * Authenticate against LDAP, provision/update local user, return user with roles.
 */
const authenticateLdapUser = async ({ username, password }) => {
  const safeUsername = validateUsername(username);
  validatePassword(password);

  assertLdapAuthConfigured();
  const { authMode } = getLdapConfig();

  try {
    if (authMode === 'direct') {
      return authenticateLdapUserDirect(safeUsername, password);
    }

    try {
      return await authenticateLdapUserService(safeUsername, password);
    } catch (serviceError) {
      const cfg = getLdapConfig();
      const canFallback =
        cfg.userDomain &&
        serviceError.code === 'LDAP_SERVICE_BIND_FAILED' &&
        (serviceError.adSubcode === '775' || serviceError.adSubcode === '52e');

      if (!canFallback) {
        throw serviceError;
      }

      logLdapEvent('warn', 'LDAP service bind failed; falling back to direct user bind', {
        username: safeUsername,
        adSubcode: serviceError.adSubcode
      });
      return authenticateLdapUserDirect(safeUsername, password);
    }
  } catch (error) {
    logLdapEvent('warn', 'LDAP login failed', {
      username: safeUsername,
      authMode,
      status: error.status,
      code: error.code,
      error: error.message
    });
    throw error;
  }
};

module.exports = {
  authenticateLdapUser,
  findLdapUserEntry,
  validateUsername,
  validatePassword
};
