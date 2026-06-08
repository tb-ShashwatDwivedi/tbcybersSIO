const crypto = require('crypto');
const axios = require('axios');
const config = require('../config/config');
const logger = require('../utils/logger');
const { isAccessTokenSessionValid } = require('./userSessionValidation');
const {
  getSessionLifetimeSeconds,
  getAccessTokenExpiresIn,
  getRefreshTokenExpiresIn
} = require('../utils/sessionTimeout');
const { getServiceUrl, isServiceHealthy } = require('./ServiceDiscovery');
const { query } = require('../database/db');
const { getPrimaryDatabase } = require('../config/ha_config');
const { getUserTypeFromRoles } = require('./platformLicenseRoleValidation');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const ldapAuthService = require('./ldap/ldapAuthService');
const { isLdapAuthConfigured } = require('../ldap/config');

// Local helpers for tokens, formatting, and password policy
const BCRYPT_ROUNDS = Math.min(
  15,
  Math.max(10, Number.parseInt(process.env.BCRYPT_ROUNDS, 10) || 12)
);

const isBcryptHash = (value) =>
  typeof value === 'string' && /^\$2[aby]\$/.test(value);

const hashPassword = (plain) => bcrypt.hash(plain, BCRYPT_ROUNDS);

const verifyStoredPassword = async (plain, stored) => {
  if (plain == null || stored == null) return false;
  const s = String(stored);
  if (isBcryptHash(s)) return bcrypt.compare(plain, s);
  return plain === s;
};

const formatUser = (user) => ({
  user_id: user.user_id,
  admin_id: user.admin_id,
  user_name: user.user_name,
  user_email: user.user_email,
  user_active_status: user.user_active_status,
  groups: Array.isArray(user.groups) ? user.groups : [],
  roles: Array.isArray(user.roles) ? user.roles : [],
  iam_roles: Array.isArray(user.iam_roles) ? user.iam_roles : []
});

const formatUserBasic = (user) => ({
  user_id: user.user_id,
  user_email: user.user_email,
  created_at: user.created_at
});

const extractRbacClaims = (rbacProfile) => {
  if (!rbacProfile || typeof rbacProfile !== 'object') {
    return {
      roleNames: [],
      permissions: []
    };
  }

  const roleNames = new Set();
  const permissions = new Set();

  const pushText = (value, target) => {
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (trimmed) {
        target.add(trimmed);
      }
    }
  };

  const collectPermissionValue = (entry) => {
    if (typeof entry === 'string') {
      pushText(entry, permissions);
      return;
    }

    if (Array.isArray(entry)) {
      entry.forEach((item) => pushText(item, permissions));
      return;
    }

    if (entry && typeof entry === 'object') {
      pushText(entry.permission_name, permissions);
    }
  };

  (rbacProfile.roles_summary || []).forEach((summary) => {
    pushText(summary?.role_name, roleNames);
  });

  (rbacProfile.role_assignments || []).forEach((assignment) => {
    pushText(assignment?.role?.role_name, roleNames);
    (assignment?.catalog_permissions || []).forEach((permission) => {
      pushText(permission?.permission_name, permissions);
    });
  });

  (rbacProfile.casbin_roles || []).forEach((role) => {
    pushText(role, roleNames);
  });

  (rbacProfile.catalog_permissions || []).forEach((permission) => {
    pushText(permission?.permission_name, permissions);
  });

  (rbacProfile.casbin_implicit_permissions || []).forEach(collectPermissionValue);

  return {
    roleNames: [...roleNames],
    permissions: [...permissions]
  };
};

// const generateToken = (user) => {
//  console.log("user in generateToken>>>>>>>", user);
//   const payload = {
//     user_id: user.user_id,
//     username: user.user_name,
//     email: user.user_email,
//     roles: user.roles || [],
//     groups: user.groups || [],
//     admin_id: user.admin_id || null
//   };
//   const secret = process.env.JWT_SECRET || 'supersecretkey';
//   const expiresIn = process.env.JWT_EXPIRES_IN || '15m';
//   return jwt.sign(payload, secret, { expiresIn });
// };

const generateToken = (sessionData) => {
  const payload = {
    user_id: sessionData.user_id,
    username: sessionData.user_name,
    email: sessionData.user_email,
    roles: sessionData.roles || [],
    groups: sessionData.groups || [],
    admin_id: sessionData.admin_id || null,
    role_name: Array.isArray(sessionData.rbac_role_names) ? sessionData.rbac_role_names : [],
    permissions: Array.isArray(sessionData.rbac_permissions) ? sessionData.rbac_permissions : [],

    // IMPORTANT
    session_id: sessionData.session_id,
    jwt_id: sessionData.jwt_id
  };

  const secret = process.env.JWT_SECRET || 'supersecretkey';

  const expiresIn =
    (process.env.JWT_EXPIRY && String(process.env.JWT_EXPIRY).trim()) ||
    getAccessTokenExpiresIn() ||
    process.env.JWT_EXPIRES_IN ||
    '15m';

  return jwt.sign(payload, secret, { expiresIn });
};
// const generateRefreshToken = (user) => {
//   const payload = { user_id: user.user_id };
//   const secret = process.env.JWT_REFRESH_SECRET || 'refreshsecretkey';
//   const expiresIn = process.env.JWT_REFRESH_EXPIRES_IN || '7d';
//   return jwt.sign(payload, secret, { expiresIn });
// };
const generateRefreshToken = (sessionData) => {
  const payload = {
    user_id: sessionData.user_id,
    session_id: sessionData.session_id,
    jwt_id: sessionData.jwt_id
  };

  const secret =
    process.env.JWT_REFRESH_SECRET ||
    'refreshsecretkey';

  const expiresIn =
    getRefreshTokenExpiresIn() ||
    process.env.JWT_REFRESH_EXPIRES_IN ||
    '7d';

  return jwt.sign(payload, secret, { expiresIn });
};
/**
 * Decode Keycloak access token without verification to extract roles
 */
const decodeKeycloakToken = (accessToken) => {
  try {
    // Decode without verification to extract payload
    const decoded = jwt.decode(accessToken, { complete: true });
    if (!decoded || !decoded.payload) {
      logger.warn('Failed to decode Keycloak access token');
      return null;
    }

    const payload = decoded.payload;
    logger.debug('Decoded Keycloak token payload', {
      sub: payload.sub,
      resource_access: payload.resource_access
    });

    return payload;
  } catch (error) {
    logger.error('Failed to decode Keycloak access token', { error: error.message });
    return null;
  }
};

/**
 * Extract IAM roles from Keycloak token resource_access for client "1234"
 */
const extractIamRolesFromKeycloakToken = (keycloakToken) => {
  if (!keycloakToken || !keycloakToken.resource_access) {
    return [];
  }

  // Only extract roles from client "1234"
  const client1234 = keycloakToken.resource_access[`${process.env.IAM_CLIENT_ID}`];
  if (client1234 && client1234.roles && Array.isArray(client1234.roles)) {
    return client1234.roles;
  }

  return [];
};

/**
 * Keycloak admin API helpers
 */
const getKeycloakAdminToken = async () => {
  const kc = getKeycloakConfig();
  const tokenUrl = `${kc.baseUrl}/realms/master/protocol/openid-connect/token`;
  const params = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: kc.clientId,
    client_secret: kc.clientSecret
  });
  const response = await axios.post(tokenUrl, params, {
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    timeout: 15000,
    httpsAgent: new (require('https').Agent)({ rejectUnauthorized: false })
  });
  console.log('response.data in getKeycloakAdminToken>>>>>>>', response.data);
  return response.data?.access_token;
};

const fetchKeycloakRealmRolesForUser = async (adminToken, keycloakUserId) => {
  const kc = getKeycloakConfig();
  console.log('kc in fetchKeycloakRealmRolesForUser>>>>>>>', keycloakUserId);
  const url = `${kc.baseUrl}/admin/realms/${kc.realm}/users/${keycloakUserId}/role-mappings/realm`;
  const response = await axios.get(url, {
    headers: { Authorization: `Bearer ${adminToken}` },
    timeout: 15000,
    httpsAgent: new (require('https').Agent)({ rejectUnauthorized: false })
  });
  console.log('response.data in fetchKeycloakRealmRolesForUser>>>>>>>', response.data);
  const roles = Array.isArray(response.data) ? response.data : [];
  console.log('roles in fetchKeycloakRealmRolesForUser>>>>>>>', roles);
  return roles.map(r => r.name).filter(Boolean);
};

const syncKeycloakRolesToLocal = async (localUserId, roleNames) => {
  // If Keycloak returned no roles, do not wipe existing roles. Caller can decide defaults.
  if (!Array.isArray(roleNames) || roleNames.length === 0) return null;

  // Start a transaction-like sequence for safety
  await query('BEGIN', [], { isWrite: true });
  try {
    // Clear current user role mappings
    await query(`DELETE FROM user_roles WHERE user_id = $1`, [localUserId], { isWrite: true });

    const assigned = [];
    for (const roleName of roleNames) {
      const roleInsert = await query(
        `INSERT INTO roles (role_name)
         VALUES ($1)
         ON CONFLICT (role_name) DO UPDATE SET role_name = EXCLUDED.role_name
         RETURNING role_id, role_name`,
        [roleName],
        { isWrite: true }
      );
      const roleId = roleInsert.rows[0].role_id;
      assigned.push(roleInsert.rows[0].role_name);
      await query(
        `INSERT INTO user_roles (user_id, role_id)
         VALUES ($1, $2)
         ON CONFLICT DO NOTHING`,
        [localUserId, roleId],
        { isWrite: true }
      );
    }

    await query('COMMIT', [], { isWrite: true });
    return assigned;
  } catch (e) {
    await query('ROLLBACK', [], { isWrite: true }).catch(() => { });
    throw e;
  }
};

const validatePassword = async (password, username, email, lastHashes = []) => {
  if (!password || password.length < 8) return 'Password must be at least 8 characters';
  if (username && password.toLowerCase().includes(String(username).toLowerCase())) return 'Password cannot contain username';
  if (email) {
    const local = String(email).split('@')[0];
    if (password.toLowerCase().includes(local.toLowerCase())) return 'Password cannot contain email local part';
  }
  for (const prev of lastHashes) {
    if (prev != null && (await verifyStoredPassword(password, prev))) {
      return 'Cannot reuse a recent password';
    }
  }
  return null;
};

/**
 * Get Auth service URL
 */
const getAuthServiceUrl = async () => {
  try {
    const isHealthy = await isServiceHealthy('auth');
    if (!isHealthy) {
      throw new Error('Auth service is not healthy');
    }
    return getServiceUrl('auth');
  } catch (error) {
    logger.error('Failed to get Auth service URL', { error: error.message });
    throw error;
  }
};

/**
 * Get Keycloak configuration
 */
const getKeycloakConfig = () => {
  return {
    baseUrl: process.env.IAM_BASE_URL,
    realm: process.env.IAM_REALM,
    clientId: process.env.IAM_CLIENT_ID || 'jumpserver',
    clientSecret: process.env.IAM_CLIENT_SECRET,
    redirectUri: process.env.IAM_REDIRECT_URI || 'https://192.168.0.26:9000/auth/callback'
  };
};

/**
 * Generate Keycloak authorization URL
 */
const getKeycloakAuthUrl = () => {
  const config = getKeycloakConfig();
  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: 'code',
    scope: 'openid profile email',
    state: Math.random().toString(36).substring(7) // Random state for security
  });

  return `${config.baseUrl}/realms/${config.realm}/protocol/openid-connect/auth?${params.toString()}`;
};

/**
 * Exchange authorization code for tokens
 */
const exchangeCodeForTokens = async (code) => {
  try {
    const config = getKeycloakConfig();
    const tokenUrl = `${config.baseUrl}/realms/${config.realm}/protocol/openid-connect/token`;

    const response = await axios.post(tokenUrl, new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code: code,
      redirect_uri: config.redirectUri
    }), {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      timeout: 10000,
      httpsAgent: new (require('https').Agent)({
        rejectUnauthorized: false
      })
    });

    logger.info('Keycloak tokens exchanged successfully');
    return response.data;
  } catch (error) {
    logger.error('Failed to exchange code for tokens', { error: error.message });
    throw error;
  }
};

/**
 * Get user info from Keycloak
 */
const getKeycloakUserInfo = async (accessToken) => {
  try {
    const config = getKeycloakConfig();
    const userInfoUrl = `${config.baseUrl}/realms/${config.realm}/protocol/openid-connect/userinfo`;

    const response = await axios.get(userInfoUrl, {
      headers: {
        'Authorization': `Bearer ${accessToken}`
      },
      timeout: 10000,
      httpsAgent: new (require('https').Agent)({
        rejectUnauthorized: false
      })
    });

    logger.info('Keycloak user info retrieved successfully');
    return response.data;
  } catch (error) {
    logger.error('Failed to get Keycloak user info', { error: error.message });
    throw error;
  }
};

/**
 * Create or update user from Keycloak data
 */
const createOrUpdateUserFromKeycloak = async (keycloakUser, keycloakAccessToken = null) => {
  try {
    const { sub: keycloakId, preferred_username: username, email, given_name: firstName, family_name: lastName } = keycloakUser;

    // Extract IAM roles from Keycloak access token if provided
    let iamRoles = [];
    if (keycloakAccessToken) {
      const decodedToken = decodeKeycloakToken(keycloakAccessToken);
      if (decodedToken) {
        iamRoles = extractIamRolesFromKeycloakToken(decodedToken);
        logger.info('Extracted IAM roles from Keycloak token', {
          userId: keycloakId,
          iamRoles
        });
      }
    }

    // Check if user exists by email
    const existingUser = await query(
      `SELECT u.user_id, u.user_name, u.user_email, u.user_active_status,
              COALESCE(array_agg(DISTINCT rg.group_name) FILTER (WHERE rg.group_name IS NOT NULL), '{}'::text[]) AS groups,
              COALESCE(array_agg(DISTINCT r.role_name) FILTER (WHERE r.role_name IS NOT NULL), '{}'::text[]) AS roles
       FROM users u
       LEFT JOIN user_role_groups urg ON u.user_id = urg.user_id
       LEFT JOIN role_groups rg ON urg.group_id = rg.group_id
       LEFT JOIN user_roles ur ON u.user_id = ur.user_id
       LEFT JOIN roles r ON ur.role_id = r.role_id
       WHERE u.user_email = $1 AND u.is_deleted = false
       GROUP BY u.user_id, u.user_name, u.user_email, u.user_active_status`,
      [email]
    );

    let user;
    if (existingUser.rows.length > 0) {
      // Update existing user
      user = existingUser.rows[0];
      await query(
        `UPDATE users 
         SET user_name = $1, first_name = $2, last_name = $3, keycloak_id = $4, updated_at = CURRENT_TIMESTAMP
         WHERE user_id = $5`,
        [username, firstName, lastName, keycloakId, user.user_id],
        { isWrite: true }
      );

      // Add IAM roles to existing user
      user.iam_roles = iamRoles;
    } else {
      // Create new user
      await query('BEGIN', [], { isWrite: true });

      const insertUserQuery = `
        INSERT INTO users (user_name, user_email, first_name, last_name, user_active_status, keycloak_id)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING user_id, user_name, user_email, user_contact, first_name, last_name, user_active_status, is_deleted, created_at, updated_at;
      `;

      const userResult = await query(insertUserQuery, [
        username,
        email,
        firstName,
        lastName,
        true, // Active by default
        keycloakId
      ], { isWrite: true });

      user = userResult.rows[0];

      // Assign default role
      const roleResult = await query(
        `INSERT INTO roles (role_name)
         VALUES ($1)
         ON CONFLICT (role_name) DO UPDATE SET role_name = EXCLUDED.role_name
         RETURNING role_id, role_name`,
        ['user'],
        { isWrite: true }
      );

      await query(
        `INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [user.user_id, roleResult.rows[0].role_id],
        { isWrite: true }
      );

      user.roles = [roleResult.rows[0].role_name];
      user.groups = [];

      await query('COMMIT', [], { isWrite: true });
    }

    // Add IAM roles to user object
    user.iam_roles = iamRoles;

    // Fetch Keycloak roles for this user and sync to local if available
    // try {
    //   const adminToken = await getKeycloakAdminToken();
    //   const kcRoleNames = await fetchKeycloakRealmRolesForUser(adminToken, keycloakId);
    //   if (kcRoleNames && kcRoleNames.length > 0) {
    //     const assigned = await syncKeycloakRolesToLocal(user.user_id, kcRoleNames);
    //     if (assigned && assigned.length > 0) {
    //       user.roles = assigned;
    //     }
    //   }
    // } catch (e) {
    //   logger.warn('Keycloak role sync skipped/failed', { error: e.message, userId: user.user_id });
    // }

    return user;
  } catch (error) {
    await query('ROLLBACK', [], { isWrite: true }).catch(() => { });
    logger.error('Failed to create/update user from Keycloak', { error: error.message });
    throw error;
  }
};

/**
 * Keycloak SSO login
 */
const keycloakLogin = async (code, reqMeta = {}) => {
  try {
    // Exchange code for tokens
    const tokens = await exchangeCodeForTokens(code);

    // Get user info from Keycloak
    const keycloakUser = await getKeycloakUserInfo(tokens.access_token);

    // Create or update user in local database (includes role sync)
    const user = await createOrUpdateUserFromKeycloak(keycloakUser, tokens.access_token);

    const { session } = await createUserSession(user, reqMeta);
    const sessionPayload = {
      ...user,
      session_id: session.session_id,
      jwt_id: session.jwt_id
    };

    logger.info('Keycloak SSO login successful', {
      userId: user.user_id,
      email: user.user_email,
      username: user.user_name
    });

    console.log('user in keycloakLogin> ', user);

    return {
      message: 'SSO login successful',
      token,
      refreshToken,
      keycloakAccessToken: tokens.access_token,
      keycloakRefreshToken: tokens.refresh_token,
      user: formatUser(user)
    };
  } catch (error) {
    logger.error('Failed to process Keycloak SSO login', { error: error.message });
    throw error;
  }
};

/**
 * Refresh Keycloak token
 */
const refreshKeycloakToken = async (refreshToken) => {
  try {
    const config = getKeycloakConfig();
    const tokenUrl = `${config.baseUrl}/realms/${config.realm}/protocol/openid-connect/token`;

    const response = await axios.post(tokenUrl, new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: config.clientId,
      client_secret: config.clientSecret,
      refresh_token: refreshToken
    }), {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      timeout: 10000,
      httpsAgent: new (require('https').Agent)({
        rejectUnauthorized: false
      })
    });

    logger.info('Keycloak token refreshed successfully');
    return response.data;
  } catch (error) {
    logger.error('Failed to refresh Keycloak token', { error: error.message });
    throw error;
  }
};

/**
 * Logout from Keycloak
 */
const keycloakLogout = async (refreshToken) => {
  try {
    const config = getKeycloakConfig();
    const logoutUrl = `${config.baseUrl}/realms/${config.realm}/protocol/openid-connect/logout`;

    await axios.post(logoutUrl, new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      refresh_token: refreshToken
    }), {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      timeout: 10000,
      httpsAgent: new (require('https').Agent)({
        rejectUnauthorized: false
      })
    });

    logger.info('Keycloak logout successful');
    return { message: 'Logout successful' };
  } catch (error) {
    logger.error('Failed to logout from Keycloak', { error: error.message });
    throw error;
  }
};

/**
 * Keycloak ROPC (Resource Owner Password Credentials) login
 */
const keycloakRopcLogin = async (username, password, reqMeta = {}) => {
  try {
    const config = getKeycloakConfig();
    const tokenUrl = `${config.baseUrl}/realms/${config.realm}/protocol/openid-connect/token`;

    // Request access token using ROPC flow
    const tokenResponse = await axios.post(tokenUrl, new URLSearchParams({
      grant_type: 'password',
      client_id: config.clientId,
      client_secret: config.clientSecret,
      username: username,
      password: password,
      scope: 'openid profile email'
    }), {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      timeout: 30000,
      httpsAgent: new (require('https').Agent)({
        rejectUnauthorized: false
      })
    });

    const tokens = tokenResponse.data;
    logger.info('Keycloak ROPC tokens obtained successfully');

    // Get user info from Keycloak using the access token
    const keycloakUser = await getKeycloakUserInfo(tokens.access_token);

    // Create or update user in local database (includes role sync)
    const user = await createOrUpdateUserFromKeycloak(keycloakUser, tokens.access_token);

    const { session } = await createUserSession(user, reqMeta);
    const sessionPayload = {
      ...user,
      session_id: session.session_id,
      jwt_id: session.jwt_id
    };

    // TBPAM token flow temporarily disabled — RBAC catalog external user profile is fetched instead (non-fatal)
    const tbpamToken = null;
    // try {
    //   console.log("for pam token in ROPC login, username and password are ", username, password);
    //   const tbpamResponse = await getTbpamToken(username, password);
    //   if (tbpamResponse.status === 200) tbpamToken = tbpamResponse.data;
    //   console.log('tbpamToken in ropc>>>>>>>', tbpamToken);
    // } catch (e) {
    //   logger.warn('TBPAM token retrieval failed during ROPC login', { error: e.message });
    // }

    let rbacCatalogExternalUserProfile = null;
    try {
      const profileBody = await fetchRbacCatalogExternalUserProfile(user.user_name);
      if (profileBody?.success && profileBody.data) {
        rbacCatalogExternalUserProfile = profileBody.data;
      }
    } catch (e) {
      logger.warn('RBAC catalog external user profile fetch failed during ROPC login', {
        error: e.message,
        username: user.user_name
      });
    }

    const rbacClaims = extractRbacClaims(rbacCatalogExternalUserProfile);
    sessionPayload.rbac_role_names = rbacClaims.roleNames;
    sessionPayload.rbac_permissions = rbacClaims.permissions;

    const token = generateToken(sessionPayload);
    const refreshToken = generateRefreshToken(sessionPayload);

    logger.info('Keycloak ROPC login successful', {
      userId: user.user_id,
      email: user.user_email,
      username: user.user_name,
      tbpamTokenAvailable: !!tbpamToken,
      rbacCatalogProfileAvailable: !!rbacCatalogExternalUserProfile
    });

    return {
      message: 'ROPC login successful',
      token,
      refreshToken,
      keycloakAccessToken: tokens.access_token,
      keycloakRefreshToken: tokens.refresh_token,
      tbpamToken,
      rbacCatalogExternalUserProfile,
      user: formatUser(user)
    };
  } catch (error) {
    logger.error('Failed to process Keycloak ROPC login', {
      error: error.message,
      username: username
    });

    // Handle specific Keycloak errors
    if (error.response?.status === 401) {
      const err = new Error('Invalid username or password');
      err.status = 401;
      throw err;
    } else if (error.response?.status === 400) {
      const err = new Error('Invalid request or user credentials');
      err.status = 400;
      throw err;
    }

    throw error;
  }
};

/**
 * Get all roles
 */
const getAllRoles = async () => {
  try {
    const sql = `
      SELECT role_id, role_name
      FROM roles
      ORDER BY role_id ASC
    `;
    const result = await query(sql);
    console.log("result.rows in getAllRoles>>>>>>>", result.rows);
    logger.debug('All roles retrieved from database', {
      roleCount: result.rows?.length || 0
    });
    return { roles: result.rows };
  } catch (error) {
    logger.error('Failed to get all roles from database', { error: error.message });
    throw error;
  }
};

/**
 * User registration
 */


// ==============================
// PLATFORM LICENSE CHECK (LOCKED)
// ==============================
const buildLicenseLimitError = (isAdmin) => {
  const err = new Error(isAdmin ? 'Admin license limit exceeded' : 'User license limit exceeded');
  err.status = 403;
  err.code = isAdmin ? 'ADMIN_LICENSE_LIMIT_EXCEEDED' : 'USER_LICENSE_LIMIT_EXCEEDED';
  return err;
};

const assertPlatformLicenseForRegistration = async (client, isAdmin) => {
  const usersCountResult = await client.query(
    `SELECT COUNT(*)::INT AS total_users FROM users`
  );

  if ((usersCountResult.rows?.[0]?.total_users || 0) === 0) {
    return { skipLicenseUpdate: true };
  }

  const licenseResult = await client.query(
    `SELECT max_admins, current_admins, max_users, current_users
     FROM platform_license
     WHERE status IN ('active','validated')
     LIMIT 1
     FOR UPDATE`
  );

  if (licenseResult.rowCount === 0) {
    const err = new Error('No active platform license found');
    err.status = 403;
    throw err;
  }

  const {
    max_admins,
    current_admins,
    max_users,
    current_users
  } = licenseResult.rows[0];

  if (isAdmin) {
    if (max_admins !== null && current_admins >= max_admins) {
      throw buildLicenseLimitError(true);
    }
  } else if (max_users !== null && current_users >= max_users) {
    throw buildLicenseLimitError(false);
  }

  return { skipLicenseUpdate: false };
};

const incrementPlatformLicenseUsage = async (client, isAdmin) => {
  if (isAdmin) {
    await client.query(
      `UPDATE platform_license
       SET current_admins = current_admins + 1,
           updated_at = CURRENT_TIMESTAMP
       WHERE status IN ('active','validated')`
    );
  } else {
    await client.query(
      `UPDATE platform_license
       SET current_users = current_users + 1,
           updated_at = CURRENT_TIMESTAMP
       WHERE status IN ('active','validated')`
    );
  }
};

const decrementPlatformLicenseUsage = async (isAdmin, licenseId = null) => {
  const column = isAdmin ? 'current_admins' : 'current_users';
  const sql = licenseId
    ? `UPDATE platform_license
       SET ${column} = GREATEST(${column} - 1, 0),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $1`
    : `UPDATE platform_license
       SET ${column} = GREATEST(${column} - 1, 0),
           updated_at = CURRENT_TIMESTAMP
       WHERE status IN ('active','validated')`;

  await query(sql, licenseId ? [licenseId] : [], { isWrite: true });
};

/**
 * Enforce license limits when a user receives their first role (e.g. LDAP user after update).
 */
const assertPlatformLicenseSlotAvailable = async (isAdmin) => {
  const licenseResult = await query(
    `SELECT id, max_admins, current_admins, max_users, current_users, enforcement_mode
     FROM platform_license
     WHERE status IN ('active', 'validated')
       AND start_date <= NOW()
       AND grace_end_date >= NOW()
     ORDER BY updated_at DESC
     LIMIT 1
     FOR UPDATE`,
    [],
    { isWrite: true }
  );

  if (licenseResult.rowCount === 0) {
    const err = new Error('No active platform license found');
    err.status = 403;
    err.code = 'PLATFORM_LICENSE_NOT_ACTIVE';
    throw err;
  }

  const lic = licenseResult.rows[0];

  if (isAdmin) {
    if (lic.max_admins != null && lic.current_admins >= lic.max_admins) {
      throw buildLicenseLimitError(true);
    }
  } else if (lic.max_users != null && lic.current_users >= lic.max_users) {
    throw buildLicenseLimitError(false);
  }

  return lic;
};

const fetchUserRoleNames = async (userId) => {
  const { rows } = await query(
    `SELECT r.role_name
     FROM user_roles ur
     INNER JOIN roles r ON r.role_id = ur.role_id
     WHERE ur.user_id = $1`,
    [userId]
  );
  return rows.map((row) => row.role_name);
};

const resolveIsAdminFromRoles = async (roles = []) => {
  if (!Array.isArray(roles) || roles.length === 0) return false;
  const { isAdmin } = await getUserTypeFromRoles(roles);
  return isAdmin;
};

/**
 * When admin ↔ non-admin role changes, enforce platform_license limits (same rules as create user)
 * and return the locked license row for follow-up counter updates.
 */
const assertPlatformLicenseForRoleChange = async (wasAdmin, willBeAdmin) => {
  if (wasAdmin === willBeAdmin) return null;

  const result = await query(
    `SELECT id, max_admins, current_admins, max_users, current_users, enforcement_mode
     FROM platform_license
     WHERE status IN ('active', 'validated')
       AND start_date <= NOW()
       AND grace_end_date >= NOW()
     ORDER BY updated_at DESC
     LIMIT 1
     FOR UPDATE`,
    [],
    { isWrite: true }
  );

  if (result.rowCount === 0) {
    const err = new Error('No active platform license found');
    err.status = 403;
    err.code = 'PLATFORM_LICENSE_NOT_ACTIVE';
    throw err;
  }

  const lic = result.rows[0];

  if (!wasAdmin && willBeAdmin) {
    if (lic.max_admins != null && lic.current_admins >= lic.max_admins) {
      const err = new Error('Admin limit reached');
      err.status = lic.enforcement_mode === 'soft' ? 429 : 403;
      err.code = 'PLATFORM_ADMIN_LIMIT_REACHED';
      err.details = { current_admins: lic.current_admins, max_admins: lic.max_admins };
      throw err;
    }
  } else if (wasAdmin && !willBeAdmin) {
    if (lic.max_users != null && lic.current_users >= lic.max_users) {
      const err = new Error('User limit reached');
      err.status = lic.enforcement_mode === 'soft' ? 429 : 403;
      err.code = 'PLATFORM_USER_LIMIT_REACHED';
      err.details = { current_users: lic.current_users, max_users: lic.max_users };
      throw err;
    }
  }

  return lic;
};

const adjustPlatformLicenseAfterRoleChange = async (licenseRow, wasAdmin, willBeAdmin) => {
  if (!licenseRow || wasAdmin === willBeAdmin) return;

  if (!wasAdmin && willBeAdmin) {
    await query(
      `UPDATE platform_license
       SET current_admins = current_admins + 1,
           current_users = GREATEST(current_users - 1, 0),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $1`,
      [licenseRow.id],
      { isWrite: true }
    );
  } else if (wasAdmin && !willBeAdmin) {
    await query(
      `UPDATE platform_license
       SET current_admins = GREATEST(current_admins - 1, 0),
           current_users = current_users + 1,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $1`,
      [licenseRow.id],
      { isWrite: true }
    );
  }
};


// ==============================
// REGISTER USER (FINAL)
// ==============================
const registerUser = async (userData) => {
  try {
    let {
      username,
      email,
      password,
      user_contact,
      first_name,
      last_name,
      user_active_status,
      groups,
      roles,
      admin_id
    } = userData;

    // ==============================
    // DEFAULTS
    // ==============================
    if (!groups || groups.length === 0) groups = [];
    if (!roles || roles.length === 0) roles = ['user'];

    // ==============================
    // DUPLICATE CHECKS
    // ==============================
    const dupUser = await query(
      `SELECT 1 FROM users WHERE user_name = $1 AND is_deleted = false LIMIT 1`,
      [username]
    );
    if (dupUser.rowCount > 0) {
      const err = new Error('Username already exists');
      err.status = 409;
      throw err;
    }

    const dupEmail = await query(
      `SELECT 1 FROM users WHERE user_email = $1 AND is_deleted = false LIMIT 1`,
      [email]
    );
    if (dupEmail.rowCount > 0) {
      const err = new Error('Email already exists');
      err.status = 409;
      throw err;
    }

    // ==============================
    // PASSWORD VALIDATION
    // ==============================
    const policyError = await validatePassword(password, username, email, []);
    if (policyError) {
      const err = new Error(policyError);
      err.status = 400;
      throw err;
    }

    const hashedPassword = await hashPassword(password);
    const { isAdmin } = await getUserTypeFromRoles(roles);

    const primaryPool = await getPrimaryDatabase();
    const client = await primaryPool.connect();

    try {
      await client.query('BEGIN');

      const licenseState = await assertPlatformLicenseForRegistration(client, isAdmin);

      const existingDeleted = await client.query(
        `SELECT user_id FROM users WHERE user_email = $1 AND is_deleted = true LIMIT 1`,
        [email]
      );

      let user;
      let userId;

      if (existingDeleted.rowCount > 0) {
        const updateUserQuery = `
          UPDATE users 
          SET user_name = $1,
              password = $2,
              user_contact = $3,
              first_name = $4,
              last_name = $5,
              user_active_status = $6,
              is_deleted = false,
              updated_at = CURRENT_TIMESTAMP,
              admin_id = $8
          WHERE user_email = $7 AND is_deleted = true
          RETURNING *;
        `;

        const userResult = await client.query(updateUserQuery, [
          username,
          hashedPassword,
          user_contact,
          first_name,
          last_name,
          user_active_status,
          email,
          admin_id
        ]);

        user = userResult.rows[0];
        userId = user.user_id;

        await client.query(`DELETE FROM user_roles WHERE user_id = $1`, [userId]);
        await client.query(`DELETE FROM user_role_groups WHERE user_id = $1`, [userId]);
      } else {
        const insertUserQuery = `
          INSERT INTO users 
          (user_name, user_email, password, user_contact, first_name, last_name, user_active_status, admin_id)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
          RETURNING *;
        `;

        const userResult = await client.query(insertUserQuery, [
          username,
          email,
          hashedPassword,
          user_contact,
          first_name,
          last_name,
          user_active_status,
          admin_id
        ]);

        user = userResult.rows[0];
        userId = user.user_id;
      }

      const userGroups = [];
      const userRoles = [];

      for (const roleName of roles) {
        const roleResult = await client.query(
          `INSERT INTO roles (role_name)
           VALUES ($1)
           ON CONFLICT (role_name) DO UPDATE SET role_name = EXCLUDED.role_name
           RETURNING role_id, role_name`,
          [roleName]
        );

        const roleId = roleResult.rows[0].role_id;

        await client.query(
          `INSERT INTO user_roles (user_id, role_id)
           VALUES ($1, $2)
           ON CONFLICT DO NOTHING`,
          [userId, roleId]
        );

        userRoles.push(roleName);
      }

      if (!licenseState.skipLicenseUpdate) {
        await incrementPlatformLicenseUsage(client, isAdmin);
      }

      await client.query('COMMIT');

      user.roles = userRoles;
      user.groups = userGroups;

      const { session } = await createUserSession(user, {
        deviceInfo: userData.deviceInfo || null,
        ipAddress: userData.ipAddress || null
      });
      const sessionPayload = {
        ...user,
        session_id: session.session_id,
        jwt_id: session.jwt_id
      };

      const token = generateToken(sessionPayload);
      const refreshToken = generateRefreshToken(sessionPayload);

      return {
        message: 'User created successfully',
        token,
        refreshToken,
        user: formatUser(user)
      };
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }

  } catch (error) {
    logger.error('Failed to register user', {
      error: error.message,
      email: userData?.email,
      username: userData?.username
    });

    throw error;
  }
};

// const platformLicenseMiddleware = async (roles = []) => {
//   const result = await query(
//     `SELECT max_admins, current_admins, max_users, current_users
//      FROM platform_license
//      WHERE status IN ('active','validated')
//      LIMIT 1`
//   );

//   if (result.rowCount === 0) {
//     const err = new Error('No active platform license found');
//     err.status = 403;
//     throw err;
//   }

//   const {
//     max_admins,
//     current_admins,
//     max_users,
//     current_users
//   } = result.rows[0];

//   const isAdmin = roles && roles.includes('admin');

//   if (isAdmin) {
//     if (max_admins !== null && current_admins >= max_admins) {
//       const err = new Error('Admin limit exceeded');
//       err.status = 403;
//       throw err;
//     }
//   } else {
//     if (max_users !== null && current_users >= max_users) {
//       const err = new Error('User limit exceeded');
//       err.status = 403;
//       throw err;
//     }
//   }
// };
// const registerUser = async (userData) => {
//   try {
//     let {
//       username,
//       email,
//       password,
//       user_contact,
//       first_name,
//       last_name,
//       user_active_status,
//       groups,
//       roles,
//       admin_id
//     } = userData;
//     platformLicenseMiddleware(roles);
//     console.log('userData', userData);
//     if (!groups || groups.length === 0) groups = [];
//     if (!roles || roles.length === 0) roles = ['user'];

//     const dupUser = await query(`SELECT 1 FROM users WHERE user_name = $1 AND is_deleted = false LIMIT 1`, [username]);
//     if (dupUser.rowCount > 0) {
//       const err = new Error('Username already exists');
//       err.status = 409;
//       throw err;
//     }

//     const dupEmail = await query(`SELECT 1 FROM users WHERE user_email = $1 AND is_deleted = false LIMIT 1`, [email]);
//     if (dupEmail.rowCount > 0) {
//       const err = new Error('Email already exists');
//       err.status = 409;
//       throw err;
//     }

//     const policyError = await validatePassword(password, username, email, []);
//     if (policyError) {
//       const err = new Error(policyError);
//       err.status = 400;
//       throw err;
//     }

//     const hashedPassword = await hashPassword(password);

//     await query('BEGIN', [], { isWrite: true });

//     const existingDeleted = await query(
//       `SELECT user_id FROM users WHERE user_email = $1 AND is_deleted = true LIMIT 1`,
//       [email]
//     );

//     let user;
//     let userId;
//     if (existingDeleted.rowCount > 0) {
//       const updateUserQuery = `
//         UPDATE users 
//         SET user_name = $1, password = $2, user_contact = $3, first_name = $4, 
//             last_name = $5, user_active_status = $6, is_deleted = false, 
//             updated_at = CURRENT_TIMESTAMP, admin_id = $8 

//         WHERE user_email = $7 AND is_deleted = true
//         RETURNING user_id, user_name, user_email, user_contact, first_name, last_name, user_active_status, is_deleted, created_at, updated_at;
//       `;
//       const userResult = await query(updateUserQuery, [
//         username,
//         hashedPassword,
//         user_contact,
//         first_name,
//         last_name,
//         user_active_status,
//         email,
//         admin_id
//       ], { isWrite: true });
//       user = userResult.rows[0];
//       userId = user.user_id;
//       await query(`DELETE FROM user_roles WHERE user_id = $1`, [userId], { isWrite: true });
//       await query(`DELETE FROM user_role_groups WHERE user_id = $1`, [userId], { isWrite: true });
//     } else {
//       const insertUserQuery = `
//         INSERT INTO users (user_name, user_email, password, user_contact, first_name, last_name, user_active_status, admin_id)
//         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
//         RETURNING user_id, user_name, user_email, user_contact, first_name, last_name, user_active_status, is_deleted, created_at, updated_at;
//       `;
//       const userResult = await query(insertUserQuery, [
//         username,
//         email,
//         hashedPassword,
//         user_contact,
//         first_name,
//         last_name,
//         user_active_status,
//         admin_id
//       ], { isWrite: true });
//       user = userResult.rows[0];
//       userId = user.user_id;
//     }

//     const userGroups = [];
//     const userRoles = [];

//     if (groups.length > 0) {
//       for (const groupName of groups) {
//         const groupInsert = `
//           INSERT INTO role_groups (group_name)
//           VALUES ($1)
//           ON CONFLICT (group_name) DO UPDATE SET group_name = EXCLUDED.group_name
//           RETURNING group_id, group_name;
//         `;
//         const groupResult = await query(groupInsert, [groupName], { isWrite: true });
//         const groupId = groupResult.rows[0].group_id;
//         userGroups.push(groupResult.rows[0].group_name);
//         await query(`INSERT INTO user_role_groups (user_id, group_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [userId, groupId], { isWrite: true });
//         for (const roleName of roles) {
//           const roleResult = await query(
//             `INSERT INTO roles (role_name)
//              VALUES ($1)
//              ON CONFLICT (role_name) DO UPDATE SET role_name = EXCLUDED.role_name
//              RETURNING role_id, role_name;`,
//             [roleName],
//             { isWrite: true }
//           );
//           const roleId = roleResult.rows[0].role_id;
//           await query(`INSERT INTO role_group_mappings (group_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [groupId, roleId], { isWrite: true });
//           await query(`INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [userId, roleId], { isWrite: true });
//           if (!userRoles.includes(roleResult.rows[0].role_name)) userRoles.push(roleResult.rows[0].role_name);
//         }
//       }
//     } else {
//       for (const roleName of roles) {
//         const roleResult = await query(
//           `INSERT INTO roles (role_name)
//            VALUES ($1)
//            ON CONFLICT (role_name) DO UPDATE SET role_name = EXCLUDED.role_name
//            RETURNING role_id, role_name;`,
//           [roleName],
//           { isWrite: true }
//         );
//         const roleId = roleResult.rows[0].role_id;
//         await query(`INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [userId, roleId], { isWrite: true });
//         if (!userRoles.includes(roleResult.rows[0].role_name)) userRoles.push(roleResult.rows[0].role_name);
//       }
//     }

//     // Keep platform license usage in sync for every successful active user creation/restoration.
//     await query(
//       `UPDATE platform_license
//        SET current_users = current_users + 1,
//            updated_at = CURRENT_TIMESTAMP`,
//       [],
//       { isWrite: true }
//     );

//     await query('COMMIT', [], { isWrite: true });

//     user.groups = userGroups;
//     user.roles = userRoles;

//     const token = generateToken(user);
//     const refreshToken = generateRefreshToken(user);

//     logger.info('User registered successfully', {
//       userId: user.user_id,
//       email: user.user_email,
//       username: user.user_name
//     });

//     return {
//       message: 'User created successfully',
//       token,
//       refreshToken,
//       user: formatUser(user)
//     };
//   } catch (error) {
//     await query('ROLLBACK', [], { isWrite: true }).catch(() => { });
//     logger.error('Failed to register user', {
//       error: error.message,
//       email: userData?.email,
//       username: userData?.username
//     });
//     throw error;
//   }
// };

/**
 * User login
 */

const createUserSession = async (user, reqMeta = {}) => {
  const jwtId = crypto.randomUUID();
  const sessionLifetimeSeconds = getSessionLifetimeSeconds();

  await query('BEGIN', [], { isWrite: true });
  try {
    await query(
      `
    UPDATE user_sessions
    SET
      is_active = false,
      revoked = true,
      last_seen = CURRENT_TIMESTAMP
    WHERE user_id = $1
      AND is_active = true
  `,
      [user.user_id],
      { isWrite: true }
    );

    const sessionResult = await query(
      `
    INSERT INTO user_sessions (
      user_id,
      jwt_id,
      device_info,
      ip_address,
      is_active,
      revoked,
      expires_at
    )
    VALUES (
      $1,
      $2,
      $3,
      $4,
      true,
      false,
      CURRENT_TIMESTAMP + make_interval(secs => $5::double precision)
    )
    RETURNING *
  `,
      [
        user.user_id,
        jwtId,
        reqMeta.deviceInfo || null,
        reqMeta.ipAddress || null,
        sessionLifetimeSeconds
      ],
      { isWrite: true }
    );

    await query('COMMIT', [], { isWrite: true });

    return {
      session: sessionResult.rows[0],
      jwtId
    };
  } catch (err) {
    await query('ROLLBACK', [], { isWrite: true }).catch(() => {});
    throw err;
  }
};

const revokeUserSession = async (userId, sessionId) => {
  await query(
    `UPDATE user_sessions
     SET is_active = false,
         revoked = true,
         last_seen = CURRENT_TIMESTAMP
     WHERE user_id = $1::uuid
       AND session_id = $2::uuid`,
    [userId, sessionId],
    { isWrite: true }
  );
};

/**
 * Issue JWT session tokens after successful authentication (local or LDAP).
 */
const finalizeUserLogin = async (user, credentials, options = {}) => {
  const { useLdap = false, tbpamToken = null, tbpamresponse = null } = options;

  const sessionMeta = {
    deviceInfo: credentials.deviceInfo || null,
    ipAddress: credentials.ipAddress || null
  };
  const { session } = await createUserSession(user, sessionMeta);
  const sessionPayload = {
    ...user,
    session_id: session.session_id,
    jwt_id: session.jwt_id
  };

  let rbacCatalogExternalUserProfile = null;
  try {
    const externalUserId = credentials.username || user.user_name;
    const profileBody = await fetchRbacCatalogExternalUserProfile(externalUserId);
    if (profileBody?.success && profileBody.data) {
      rbacCatalogExternalUserProfile = profileBody.data;
    }
  } catch (e) {
    logger.warn('RBAC catalog external user profile fetch failed during login', {
      error: e.message,
      username: user.user_name
    });
  }

  const rbacClaims = extractRbacClaims(rbacCatalogExternalUserProfile);
  sessionPayload.rbac_role_names = rbacClaims.roleNames;
  sessionPayload.rbac_permissions = rbacClaims.permissions;

  const token = generateToken(sessionPayload);
  const refreshToken = generateRefreshToken(sessionPayload);

  logger.info('User logged in successfully', {
    userId: user.user_id,
    adminId: user.admin_id,
    email: user.user_email,
    username: user.user_name,
    useLdap,
    tbpamTokenAvailable: !!tbpamToken,
    rbacCatalogProfileAvailable: !!rbacCatalogExternalUserProfile
  });

  return {
    message: 'Login successful',
    token,
    refreshToken,
    tbpamToken,
    rbacCatalogExternalUserProfile,
    user: formatUser(user),
    tbpamresponse
  };
};

/**
 * LDAP-only login entry point (also used when useLdap=true on /api/auth/login).
 */
const loginLdapUser = async (credentials) => {
  if (!isLdapAuthConfigured()) {
    const err = new Error('LDAP is not configured');
    err.status = 503;
    throw err;
  }

  const loginUsername = credentials.username || credentials.email;
  const user = await ldapAuthService.authenticateLdapUser({
    username: loginUsername,
    password: credentials.password,
    ldapProviderId: credentials.ldapProviderId,
    email: credentials.email
  });

  return finalizeUserLogin(user, credentials, { useLdap: true });
};

const loginUser = async (credentials) => {
  try {
    const { username, password, useLdap, guacTotp, tbpamForwardedFor } = credentials;
    let user;
    let tbpamToken = null;
    let tbpamresponse = null;

    if (useLdap) {
      return loginLdapUser(credentials);
    }

    { 

      tbpamresponse = await getTbpamToken(username, password, {
        guacTotp,
        forwardedFor: tbpamForwardedFor,
        nonFatal: true
      });
      console.log('tbpamresponse in loginUser>>>>>>>', tbpamresponse);
      if (tbpamresponse?.status === 200) {
        tbpamToken = tbpamresponse.data ?? tbpamresponse;
      } else if (tbpamresponse?.authToken) {
        tbpamToken = tbpamresponse;
      }

      const userResult = await query(
        `SELECT 
            u.user_id, 
            u.user_name, 
            u.user_email, 
            u.password,
            u.user_active_status,
            u.admin_id,
            COALESCE(
              array_agg(DISTINCT rg.group_name) FILTER (WHERE rg.group_name IS NOT NULL),
              '{}'::text[]
            ) AS groups,
            COALESCE(
              array_agg(DISTINCT r.role_name) FILTER (WHERE r.role_name IS NOT NULL),
              '{}'::text[]
            ) AS roles
         FROM users u
         LEFT JOIN user_role_groups urg ON u.user_id = urg.user_id
         LEFT JOIN role_groups rg ON urg.group_id = rg.group_id
         LEFT JOIN user_roles ur ON u.user_id = ur.user_id
         LEFT JOIN roles r ON ur.role_id = r.role_id
         WHERE u.user_name = $1 AND u.is_deleted = false
         GROUP BY u.user_id, u.user_name, u.user_email, u.password, u.user_active_status, u.admin_id`,
        [username]
      );

      user = userResult.rows[0];
      if (!user) {
        const err = new Error('Invalid username or password');
        err.status = 404;
        throw err;
      }

      const passwordOk = await verifyStoredPassword(password, user.password);
      if (!passwordOk) {
        const err = new Error('Invalid username or password');
        err.status = 400;
        throw err;
      }

      if (!user.user_active_status) {
        const err = new Error('User account is inactive');
        err.status = 403;
        throw err;
      }

      if (!isBcryptHash(user.password)) {
        try {
          const upgraded = await hashPassword(password);
          await query(
            `UPDATE users SET password = $1, updated_at = CURRENT_TIMESTAMP WHERE user_id = $2`,
            [upgraded, user.user_id],
            { isWrite: true }
          );
        } catch (e) {
          logger.warn('Failed to upgrade legacy password hash on login', {
            userId: user.user_id,
            error: e.message
          });
        }
      }
    }

    return finalizeUserLogin(user, credentials, { useLdap: false, tbpamToken, tbpamresponse });
  } catch (error) {
    logger.error('Failed to login user', {
      error: error.message,
      email: credentials.email,
      useLdap: credentials.useLdap || false
    });
    throw error;
  }
};

/**
 * User logout
 */
const logoutUser = async (token) => {
  try {
    const authUrl = await getAuthServiceUrl();

    const response = await axios.post(`${authUrl}/api/auth/logout`, {}, {
      headers: {
        'Authorization': `Bearer ${token}`
      },
      timeout: 5000
    });

    logger.info('User logged out successfully');

    return response.data;
  } catch (error) {
    logger.error('Failed to logout user', {
      error: error.message
    });
    throw error;
  }
};

/**
 * Refresh authentication token
 */
const refreshToken = async (refreshTokenStr, authToken) => {
  try {
    if (!refreshTokenStr) {
      const err = new Error('Refresh token required');
      err.status = 401;
      throw err;
    }

    const decoded = jwt.verify(refreshTokenStr, process.env.JWT_REFRESH_SECRET || 'refreshsecretkey');

    const sessionId = decoded.session_id;
    const jwtId = decoded.jwt_id;
    if (!decoded.user_id || !sessionId || !jwtId) {
      const err = new Error('Invalid refresh token');
      err.status = 401;
      throw err;
    }

    const sessionStillValid = await isAccessTokenSessionValid(
      decoded.user_id,
      sessionId,
      jwtId
    );
    if (!sessionStillValid) {
      const err = new Error('Session is no longer active');
      err.status = 401;
      throw err;
    }

    const userResult = await query(
      `SELECT 
          u.user_id, 
          u.user_name, 
          u.user_email, 
          u.user_active_status,
          u.admin_id,
          COALESCE(
            array_agg(DISTINCT rg.group_name) FILTER (WHERE rg.group_name IS NOT NULL),
            '{}'::text[]
          ) AS groups,
          COALESCE(
            array_agg(DISTINCT r.role_name) FILTER (WHERE r.role_name IS NOT NULL),
            '{}'::text[]
          ) AS roles
      FROM users u
      LEFT JOIN user_role_groups urg ON u.user_id = urg.user_id
      LEFT JOIN role_groups rg ON urg.group_id = rg.group_id
      LEFT JOIN user_roles ur ON u.user_id = ur.user_id
      LEFT JOIN roles r ON ur.role_id = r.role_id
      WHERE u.user_id = $1 AND u.is_deleted = false
      GROUP BY u.user_id, u.user_name, u.user_email, u.user_active_status, u.admin_id`,
      [decoded.user_id]
    );

    const user = userResult.rows[0];
    if (!user) {
      const err = new Error('User not found');
      err.status = 401;
      throw err;
    }

    if (!user.user_active_status) {
      const err = new Error('User account is inactive');
      err.status = 403;
      throw err;
    }

    await query(
      `UPDATE user_sessions
       SET last_seen = CURRENT_TIMESTAMP
       WHERE session_id = $1::uuid AND user_id = $2::uuid`,
      [sessionId, decoded.user_id],
      { isWrite: true }
    );

    const sessionPayload = {
      ...user,
      session_id: sessionId,
      jwt_id: jwtId
    };

    const newToken = generateToken(sessionPayload);
    const newRefreshToken = generateRefreshToken(sessionPayload);

    logger.info('Token refreshed successfully', { userId: user.user_id });

    return {
      message: 'Token refreshed successfully',
      token: newToken,
      refreshToken: newRefreshToken,
      user: formatUser(user)
    };
  } catch (error) {
    logger.error('Failed to refresh token', { error: error.message });
    if (error.status) {
      throw error;
    }
    const err = new Error('Invalid refresh token');
    err.status = 403;
    throw err;
  }
};

/**
 * Change password
 */
const changePassword = async (token, oldPassword, newPassword) => {
  try {
    const authHeader = (token || '').replace('Bearer ', '');
    const decoded = jwt.verify(authHeader, process.env.JWT_SECRET || 'supersecretkey');
    const userId = decoded.user_id;

    if (!decoded.session_id || !decoded.jwt_id || !userId) {
      const err = new Error('Invalid token');
      err.status = 401;
      throw err;
    }
    const sessionOk = await isAccessTokenSessionValid(
      userId,
      decoded.session_id,
      decoded.jwt_id
    );
    if (!sessionOk) {
      const err = new Error('Session is no longer active');
      err.status = 401;
      throw err;
    }

    const userResult = await query(`SELECT * FROM users WHERE user_id = $1`, [userId]);
    const user = userResult.rows[0];
    if (!user) {
      const err = new Error('User not found');
      err.status = 404;
      throw err;
    }

    const oldOk = await verifyStoredPassword(oldPassword, user.password);
    if (!oldOk) {
      const err = new Error('Old password is incorrect');
      err.status = 400;
      throw err;
    }
    if (oldPassword === newPassword) {
      const err = new Error('New password cannot be the same as the old password');
      err.status = 400;
      throw err;
    }

    const historyResult = await query(
      `SELECT password_hash FROM user_password_history WHERE user_id = $1 ORDER BY created_at DESC LIMIT 3`,
      [userId]
    );
    const lastPasswords = historyResult.rows.map((row) => row.password_hash);

    const policyError = await validatePassword(newPassword, user.user_name, user.user_email, lastPasswords);
    if (policyError) {
      const err = new Error(policyError);
      err.status = 400;
      throw err;
    }

    const hashedPassword = await hashPassword(newPassword);

    await query(
      `INSERT INTO user_password_history (user_id, password_hash) VALUES ($1, $2)`,
      [userId, user.password],
      { isWrite: true }
    );

    await query(
      `UPDATE users SET password = $1, updated_at = CURRENT_TIMESTAMP WHERE user_id = $2`,
      [hashedPassword, userId],
      { isWrite: true }
    );

    await query(
      `DELETE FROM user_password_history 
       WHERE user_id = $1 
         AND id NOT IN (
           SELECT id FROM user_password_history 
           WHERE user_id = $1 
           ORDER BY created_at DESC 
           LIMIT 3
         )`,
      [userId],
      { isWrite: true }
    );

    logger.info('Password changed successfully', { userId });

    return { message: 'Password changed successfully', user: { user_id: userId } };
  } catch (error) {
    logger.error('Failed to change password', { error: error.message });
    throw error;
  }
};

/**
 * Get basic (non-sensitive) user info by username.
 */
const getUserBasicInfoByUsername = async (username) => {
  const normalized = String(username || '').trim();
  if (!normalized) {
    const err = new Error('Username is required');
    err.status = 400;
    throw err;
  }

  try {
    const userResult = await query(
      `SELECT user_id, user_email, created_at
       FROM users
       WHERE user_name = $1 AND is_deleted = false
       LIMIT 1`,
      [normalized]
    );

    const user = userResult.rows[0];
    if (!user) {
      const err = new Error('User not found');
      err.status = 404;
      throw err;
    }

    logger.info('User basic info retrieved', { username: normalized, userId: user.user_id });

    return {
      message: 'User basic info retrieved',
      user: formatUserBasic(user)
    };
  } catch (error) {
    if (error.status) throw error;
    logger.error('Failed to get user basic info by username', {
      error: error.message,
      username: normalized
    });
    throw error;
  }
};

/**
 * Get all users
 */
const getAllUsers = async () => {
  try {
    const sql = `
      SELECT u.user_id,
             u.user_name,
             u.user_email,
             u.admin_id,
             COALESCE(
               array_agg(DISTINCT rg.group_name) FILTER (WHERE rg.group_name IS NOT NULL),
               '{}'::text[]
             ) AS groups,
             COALESCE(
               array_agg(DISTINCT r.role_name) FILTER (WHERE r.role_name IS NOT NULL),
               '{}'::text[]
             ) AS roles,
             u.user_contact,
             u.first_name,
             u.last_name,
             u.user_active_status,
             u.is_deleted,
             u.created_at,
             u.updated_at
      FROM users u
      LEFT JOIN user_role_groups urg ON u.user_id = urg.user_id
      LEFT JOIN role_groups rg ON urg.group_id = rg.group_id
      LEFT JOIN user_roles ur ON u.user_id = ur.user_id
      LEFT JOIN roles r ON ur.role_id = r.role_id
      WHERE u.is_deleted = false
        AND NOT EXISTS (
          SELECT 1
          FROM user_roles ur2
          INNER JOIN roles r2 ON ur2.role_id = r2.role_id
          WHERE ur2.user_id = u.user_id
            AND LOWER(r2.role_name) = 'super_admin'
        )
      GROUP BY u.user_id, u.user_name, u.user_email,
               u.user_contact, u.first_name, u.last_name,
               u.user_active_status, u.is_deleted,
               u.created_at, u.updated_at, u.admin_id
      ORDER BY u.created_at DESC;
    `;
    const result = await query(sql);
    
    logger.info('All users retrieved successfully', {
      userCount: result.rows?.length || 0
    });
    return { users: result.rows };
  } catch (error) {
    logger.error('Failed to get all users', { error: error.message });
    throw error;
  }
};

/**
 * RBAC catalog: external user profile (replaces TBPAM token enrichment during login for now).
 * GET /api/v1/rbac/catalog/external-users/:externalUserId/profile
 */
const fetchRbacCatalogExternalUserProfile = async (externalUserId) => {

  const base = `https://localhost:${process.env.PORT || 5002}`;
  const id = encodeURIComponent(String(externalUserId || '').trim());
  if (!id) {
    throw new Error('external_user_id is required');
  }
  const url = `${base}/api/v1/rbac/catalog/external-users/${id}/profile`;
  console.log('url in fetchRbacCatalogExternalUserProfile>>>>>>>', url);
  const response = await axios.get(url, {
    timeout: 20000,
    headers: { Accept: 'application/json' },
    httpsAgent: new (require('https').Agent)({
      rejectUnauthorized: false
    })
  });
  return response.data;
};

const resolveTbpamServiceBaseUrl = () => {
  const raw = (process.env.TBPAM_SERVICE_URL || 'https://192.168.0.19:4002').trim();
  if (!raw) return 'https://192.168.0.19:4002';

  if (raw.startsWith('[')) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return String(parsed[0]).trim().replace(/\/+$/, '');
      }
    } catch (e) {
      logger.warn('Failed to parse TBPAM_SERVICE_URL JSON array', { error: e.message });
    }
  }

  if (raw.includes(',')) {
    const first = raw.split(',')[0].trim();
    if (first) return first.replace(/\/+$/, '');
  }

  return raw.replace(/\/+$/, '');
};

/** First client IP from X-Forwarded-For; strips ::ffff: IPv4-mapped prefix. */
const normalizeForwardedFor = (forwardedFor) => {
  if (forwardedFor == null || String(forwardedFor).trim() === '') return null;
  const first = String(forwardedFor).split(',')[0].trim();
  return first.replace(/^::ffff:/i, '') || null;
};

/**
 * GET /v1/tbpam/getAuthToken — Guacamole auth (public; X-Forwarded-For required).
 */
const getTbpamToken = async (username, password, options = {}) => {
  const { guacTotp, forwardedFor, nonFatal = false } = options;

  console.log('options in getTbpamToken>>>>>>>', options);

  const clientIp = normalizeForwardedFor(forwardedFor);
  if (!clientIp) {
    if (nonFatal) {
      logger.warn('TBPAM getAuthToken skipped: X-Forwarded-For is required', { username });
      return null;
    }
    const err = new Error('X-Forwarded-For is required');
    err.status = 403;
    throw err;
  }

  const baseUrl = resolveTbpamServiceBaseUrl();
  const tbpamUrl = `${baseUrl}/v1/tbpam/getAuthToken`;

  const params = {
    username: username ?? '',
    password: password ?? ''
  };
  const totp = guacTotp != null ? String(guacTotp).trim() : '';
  if (totp) {
    params['guac-totp'] = totp;
  }

  const headers = {
    Accept: 'application/json',
    'X-Forwarded-For': clientIp
  };

  const requestOptions = {
    params,
    headers,
    timeout: 20000,
    validateStatus: () => true
  };

  if (tbpamUrl.startsWith('https://')) {
    requestOptions.httpsAgent = new (require('https').Agent)({
      rejectUnauthorized: false
    });
  }

  try {
    const response = await axios.get(tbpamUrl, requestOptions);
    const body = response.data;
    const httpStatus = body?.status ?? response.status;

    if (httpStatus >= 400) {
      logger.warn('TBPAM getAuthToken returned error status', {
        username,
        httpStatus,
        success: body?.success,
        message: body?.message
      });
    } else {
      logger.info('TBPAM auth token retrieved successfully', {
        username,
        hasAuthToken: Boolean(body?.authToken),
        hasCybersioToken: Boolean(body?.cybersioToken)
      });
    }

    return body;
  } catch (error) {
    logger.error('Failed to get TBPAM auth token', {
      error: error.message,
      username,
      url: tbpamUrl
    });
    if (nonFatal) {
      return null;
    }
    throw error;
  }
};

/**
 * Update user status
 */
const updateUserStatus = async (userId, status, token) => {
  try {
    const result = await query(
      `UPDATE users
       SET user_active_status = $1, updated_at = CURRENT_TIMESTAMP
       WHERE user_id = $2
       RETURNING user_id, user_name, user_email, user_active_status`,
      [status, userId],
      { isWrite: true }
    );

    if (result.rowCount === 0) {
      const err = new Error('User not found');
      err.status = 404;
      throw err;
    }

    logger.info('User status updated successfully', {
      userId,
      status,
      updatedBy: 'system'
    });

    return {
      message: 'User status updated successfully',
      user: result.rows[0]
    };
  } catch (error) {
    logger.error('Failed to update user status', {
      error: error.message,
      userId,
      status
    });
    throw error;
  }
};

/**
 * Update user
 */
const updateUser = async (userId, userData, token) => {
  const { username, email, password, user_active_status } = userData || {};
  try {
    await query('BEGIN', [], { isWrite: true });

    const existingRoleNames = await fetchUserRoleNames(userId);
    const rolesToAssign = userData?.roles !== undefined
      ? (Array.isArray(userData.roles) ? userData.roles : [])
      : existingRoleNames;

    const hadRoles = existingRoleNames.length > 0;
    const hasRoles = rolesToAssign.length > 0;

    const wasAdmin = hadRoles ? await resolveIsAdminFromRoles(existingRoleNames) : false;
    const willBeAdmin = hasRoles ? await resolveIsAdminFromRoles(rolesToAssign) : false;

    let licenseRow = null;

    if (!hadRoles && hasRoles) {
      licenseRow = await assertPlatformLicenseSlotAvailable(willBeAdmin);
    } else if (hadRoles && !hasRoles) {
      licenseRow = await query(
        `SELECT id FROM platform_license
         WHERE status IN ('active', 'validated')
         ORDER BY updated_at DESC
         LIMIT 1
         FOR UPDATE`,
        [],
        { isWrite: true }
      ).then((r) => r.rows[0] || null);
    } else if (hadRoles && hasRoles && wasAdmin !== willBeAdmin) {
      licenseRow = await assertPlatformLicenseForRoleChange(wasAdmin, willBeAdmin);
    }

    let hashedPassword = null;
    if (password) {
      hashedPassword = await hashPassword(password);
    }

    // Build dynamic UPDATE depending on whether password is provided
    let idx = 1;
    const sets = ['user_name = $' + idx++, 'user_email = $' + idx++, 'user_active_status = $' + idx++];
    const values = [username, email, user_active_status];

    if (password) {
      sets.push('password = $' + idx++);
      values.push(hashedPassword);
    }

    const whereIdx = idx;
    values.push(userId);

    const updateUserQuery = `
      UPDATE users
      SET ${sets.join(', ')}, updated_at = CURRENT_TIMESTAMP
      WHERE user_id = $${whereIdx}
      RETURNING user_id, user_name, user_email, user_active_status, created_at, updated_at
    `;

    const userResult = await query(updateUserQuery, values, { isWrite: true });
    if (userResult.rowCount === 0) {
      await query('ROLLBACK', [], { isWrite: true });
      const err = new Error('User not found');
      err.status = 404;
      throw err;
    }

    // Clear old roles
    await query(`DELETE FROM user_roles WHERE user_id = $1`, [userId], { isWrite: true });

    // Reassign new roles (RBAC catalog role ids as strings, resolved via getUserTypeFromRoles)
    const assignedRoles = [];
    for (const roleName of rolesToAssign) {
      const roleInsert = await query(
        `INSERT INTO roles (role_name)
         VALUES ($1)
         ON CONFLICT (role_name) DO UPDATE SET role_name = EXCLUDED.role_name
         RETURNING role_id, role_name`,
        [roleName],
        { isWrite: true }
      );

      const roleId = roleInsert.rows[0].role_id;
      assignedRoles.push(roleInsert.rows[0].role_name);

      await query(
        `INSERT INTO user_roles (user_id, role_id)
         VALUES ($1, $2)
         ON CONFLICT DO NOTHING`,
        [userId, roleId],
        { isWrite: true }
      );
    }

    if (!hadRoles && hasRoles) {
      if (willBeAdmin) {
        await query(
          `UPDATE platform_license
           SET current_admins = current_admins + 1,
               updated_at = CURRENT_TIMESTAMP
           WHERE id = $1`,
          [licenseRow.id],
          { isWrite: true }
        );
      } else {
        await query(
          `UPDATE platform_license
           SET current_users = current_users + 1,
               updated_at = CURRENT_TIMESTAMP
           WHERE id = $1`,
          [licenseRow.id],
          { isWrite: true }
        );
      }
    } else if (hadRoles && !hasRoles) {
      await decrementPlatformLicenseUsage(wasAdmin, licenseRow?.id);
    } else {
      await adjustPlatformLicenseAfterRoleChange(licenseRow, wasAdmin, willBeAdmin);
    }

    await query('COMMIT', [], { isWrite: true });

    logger.info('User updated successfully', {
      userId,
      username,
      email,
      updatedBy: 'system'
    });

    return {
      message: 'User updated successfully',
      user: {
        ...userResult.rows[0],
        roles: assignedRoles
      }
    };
  } catch (error) {
    await query('ROLLBACK', [], { isWrite: true }).catch(() => { });
    logger.error('Failed to update user', {
      error: error.message,
      userId,
      username: userData?.username,
      email: userData?.email
    });
    throw error;
  }
};
/**
 * Delete user
 */
const deleteUser = async (userId, roles, token) => {
  try {
    await query('BEGIN', [], { isWrite: true });

    const existingRoleNames = await fetchUserRoleNames(userId);
    const isAdmin = await resolveIsAdminFromRoles(existingRoleNames);

    const result = await query(
      `UPDATE users
       SET is_deleted = true, updated_at = CURRENT_TIMESTAMP
       WHERE user_id = $1 
       RETURNING user_id, user_name, user_email`,
      [userId],
      { isWrite: true }
    );

    if (result.rowCount === 0) {
      const err = new Error('User not found');
      err.status = 404;
      throw err;
    }

    await query(
      `UPDATE platform_license
       SET ${isAdmin ? 'current_admins' : 'current_users'} = GREATEST(${isAdmin ? 'current_admins' : 'current_users'} - 1, 0),
           updated_at = CURRENT_TIMESTAMP`,
      [],
      { isWrite: true }
    );

    await query('COMMIT', [], { isWrite: true });

    logger.info('User deleted successfully', {
      userId,
      deletedBy: 'system'
    });

    return {
      message: 'User deleted successfully',
      user: result.rows[0]
    };
  } catch (error) {
    await query('ROLLBACK', [], { isWrite: true }).catch(() => { });
    logger.error('Failed to delete user', {
      error: error.message,
      userId
    });
    throw error;
  }
};

const getCurrentUser = async (authHeader) => {
  try {
    

    const token = authHeader.split(' ')[1];

    // verify JWT
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // assuming token contains user_id
    const userResult = await query(
      `SELECT 
          u.user_id, 
          u.user_name, 
          u.user_email,
          u.user_active_status,
          u.admin_id,
          COALESCE(
            array_agg(DISTINCT rg.group_name)
            FILTER (WHERE rg.group_name IS NOT NULL),
            '{}'::text[]
          ) AS groups,
          COALESCE(
            array_agg(DISTINCT r.role_name)
            FILTER (WHERE r.role_name IS NOT NULL),
            '{}'::text[]
          ) AS roles
       FROM users u
       LEFT JOIN user_role_groups urg ON u.user_id = urg.user_id
       LEFT JOIN role_groups rg ON urg.group_id = rg.group_id
       LEFT JOIN user_roles ur ON u.user_id = ur.user_id
       LEFT JOIN roles r ON ur.role_id = r.role_id
       WHERE u.user_id = $1
       AND u.is_deleted = false
       GROUP BY 
         u.user_id,
         u.user_name,
         u.user_email,
         u.user_active_status,
         u.admin_id`,
      [decoded.user_id]
    );

    const user = userResult.rows[0];

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    if (!user.user_active_status) {
      return res.status(403).json({
        success: false,
        message: 'User inactive'
      });
    }

    // SAME RESPONSE AS LOGIN API
    const response = await finalizeUserLogin(
      user,
      {},
      {
        useLdap: false,
        tbpamToken: null,
        tbpamresponse: null
      }
    );

    return response;

  } catch (error) {
    logger.error('Failed to get current user', {
      error: error.message
    });

    return res.status(401).json({
      success: false,
      message: 'Invalid or expired token'
    });
  }
};

module.exports = {
  getAuthServiceUrl,
  getAllRoles,
  registerUser,
  getUserTypeFromRoles,
  loginUser,
  loginLdapUser,
  logoutUser,
  refreshToken,
  changePassword,
  revokeUserSession,
  getAllUsers,
  getUserBasicInfoByUsername,
  getTbpamToken,
  updateUserStatus,
  updateUser,
  deleteUser,
  getCurrentUser,
  // Keycloak SSO functions
  getKeycloakAuthUrl,
  keycloakLogin,
  refreshKeycloakToken,
  keycloakLogout,
  keycloakRopcLogin
};
