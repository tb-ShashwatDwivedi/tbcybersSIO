const { query } = require('../../database/db');
const logger = require('../../utils/logger');
const { logLdapEvent } = require('./ldapAuditService');

const USER_ATTRS = [
  'user_id',
  'user_name',
  'user_email',
  'user_active_status',
  'admin_id',
  'ldap_provider_id',
  'ldap_dn',
  'department',
  'designation',
  'first_name',
  'last_name'
];

const fetchUserWithRoles = async (userId) => {
  const result = await query(
    `SELECT u.user_id, u.user_name, u.user_email, u.user_active_status, u.admin_id,
            u.ldap_provider_id, u.ldap_dn, u.department, u.designation, u.first_name, u.last_name,
            COALESCE(array_agg(DISTINCT rg.group_name) FILTER (WHERE rg.group_name IS NOT NULL), '{}'::text[]) AS groups,
            COALESCE(array_agg(DISTINCT r.role_name) FILTER (WHERE r.role_name IS NOT NULL), '{}'::text[]) AS roles
     FROM users u
     LEFT JOIN user_role_groups urg ON u.user_id = urg.user_id
     LEFT JOIN role_groups rg ON urg.group_id = rg.group_id
     LEFT JOIN user_roles ur ON u.user_id = ur.user_id
     LEFT JOIN roles r ON ur.role_id = r.role_id
     WHERE u.user_id = $1 AND u.is_deleted = false
     GROUP BY u.user_id, u.user_name, u.user_email, u.user_active_status, u.admin_id,
              u.ldap_provider_id, u.ldap_dn, u.department, u.designation, u.first_name, u.last_name`,
    [userId]
  );
  return result.rows[0] || null;
};

const findUserByLdapDn = async (ldapDn, ldapProviderId) => {
  if (ldapProviderId) {
    const result = await query(
      `SELECT ${USER_ATTRS.join(', ')} FROM users
       WHERE ldap_provider_id = $1 AND ldap_dn = $2 AND is_deleted = false LIMIT 1`,
      [ldapProviderId, ldapDn]
    );
    return result.rows[0] || null;
  }

  const result = await query(
    `SELECT ${USER_ATTRS.join(', ')} FROM users WHERE ldap_dn = $1 AND is_deleted = false LIMIT 1`,
    [ldapDn]
  );
  return result.rows[0] || null;
};

const findUserByUsername = async (username, ldapProviderId) => {
  if (ldapProviderId) {
    const result = await query(
      `SELECT ${USER_ATTRS.join(', ')} FROM users
       WHERE user_name = $1 AND ldap_provider_id = $2 AND is_deleted = false LIMIT 1`,
      [username, ldapProviderId]
    );
    return result.rows[0] || null;
  }

  const result = await query(
    `SELECT ${USER_ATTRS.join(', ')} FROM users WHERE user_name = $1 AND is_deleted = false LIMIT 1`,
    [username]
  );
  return result.rows[0] || null;
};

/** Match active or soft-deleted row (for re-provision after user history delete). */
const findExistingUserForProvision = async ({ ldapProviderId, ldapDn, username, email }) => {
  const select = `SELECT ${USER_ATTRS.join(', ')}, is_deleted FROM users`;

  if (ldapDn && ldapProviderId) {
    const byDn = await query(
      `${select} WHERE ldap_provider_id = $1 AND ldap_dn = $2 LIMIT 1`,
      [ldapProviderId, ldapDn]
    );
    if (byDn.rows[0]) return byDn.rows[0];
  } else if (ldapDn) {
    const byDn = await query(`${select} WHERE ldap_dn = $1 LIMIT 1`, [ldapDn]);
    if (byDn.rows[0]) return byDn.rows[0];
  }

  if (username && ldapProviderId) {
    const byName = await query(
      `${select} WHERE user_name = $1 AND ldap_provider_id = $2 LIMIT 1`,
      [username, ldapProviderId]
    );
    if (byName.rows[0]) return byName.rows[0];
  } else if (username) {
    const byName = await query(`${select} WHERE user_name = $1 LIMIT 1`, [username]);
    if (byName.rows[0]) return byName.rows[0];
  }

  if (email) {
    const byEmail = await query(`${select} WHERE user_email = $1 LIMIT 1`, [email]);
    if (byEmail.rows[0]) return byEmail.rows[0];
  }
  return null;
};

const assignUserRole = async (userId, roleName) => {
  const roleResult = await query(
    `INSERT INTO roles (role_name)
     VALUES ($1)
     ON CONFLICT (role_name) DO UPDATE SET role_name = EXCLUDED.role_name
     RETURNING role_id, role_name`,
    [roleName],
    { isWrite: true }
  );

  await query(`DELETE FROM user_roles WHERE user_id = $1`, [userId], { isWrite: true });

  await query(
    `INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [userId, roleResult.rows[0].role_id],
    { isWrite: true }
  );

  return roleResult.rows[0].role_name;
};

const syncUserRoleGroups = async (userId, ldapGroupNames = [], ldapProviderId = null) => {
  await query(`DELETE FROM user_role_groups WHERE user_id = $1`, [userId], { isWrite: true });

  const syncedGroups = [];
  for (const groupName of ldapGroupNames) {
    let groupResult;
    if (ldapProviderId) {
      groupResult = await query(
        `INSERT INTO role_groups (group_name, ldap_provider_id)
         VALUES ($1, $2)
         ON CONFLICT (ldap_provider_id, group_name) WHERE ldap_provider_id IS NOT NULL
         DO UPDATE SET group_name = EXCLUDED.group_name
         RETURNING group_id, group_name`,
        [groupName, ldapProviderId],
        { isWrite: true }
      );
    } else {
      groupResult = await query(
        `INSERT INTO role_groups (group_name)
         VALUES ($1)
         ON CONFLICT (group_name) DO UPDATE SET group_name = EXCLUDED.group_name
         RETURNING group_id, group_name`,
        [groupName],
        { isWrite: true }
      );
    }

    await query(
      `INSERT INTO user_role_groups (user_id, group_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [userId, groupResult.rows[0].group_id],
      { isWrite: true }
    );
    syncedGroups.push(groupResult.rows[0].group_name);
  }
  return syncedGroups;
};

/**
 * Create or refresh gateway user from LDAP. Does not assign RBAC/catalog roles —
 * roles are assigned later via user update (User Management).
 */
const provisionUserFromLdap = async (ldapUser, ldapProviderId) => {
  const {
    username,
    email,
    first_name,
    last_name,
    department,
    designation,
    ldap_dn: ldapDn,
    groups
  } = ldapUser;

  if (!username || !email) {
    const missing = [];
    if (!username) missing.push('username (sAMAccountName or login id)');
    if (!email) missing.push('email (mail, userPrincipalName, or LDAP_EMAIL_DOMAIN)');
    const err = new Error(`LDAP user is missing required fields: ${missing.join(', ')}`);
    err.status = 422;
    throw err;
  }

  const existing = await findExistingUserForProvision({
    ldapProviderId,
    ldapDn,
    username,
    email
  });
  const wasDeleted = existing?.is_deleted === true;

  await query('BEGIN', [], { isWrite: true });

  try {
    let userId;

    if (existing) {
      userId = existing.user_id;
      await query(
        `UPDATE users
         SET user_name = $1, user_email = $2, first_name = $3, last_name = $4,
             department = $5, designation = $6, ldap_dn = $7, ldap_provider_id = $8,
             user_active_status = true, is_deleted = false,
             updated_at = CURRENT_TIMESTAMP
         WHERE user_id = $9`,
        [
          username,
          email,
          first_name,
          last_name,
          department,
          designation,
          ldapDn,
          ldapProviderId,
          userId
        ],
        { isWrite: true }
      );
      logLdapEvent('info', wasDeleted ? 'LDAP user reactivated' : 'LDAP user updated', {
        userId,
        username,
        ldapProviderId,
        reactivated: wasDeleted
      });
    } else {
      const insertResult = await query(
        `INSERT INTO users (
           user_name, user_email, first_name, last_name,
           department, designation, ldap_dn, ldap_provider_id, user_active_status
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true)
         RETURNING user_id`,
        [
          username,
          email,
          first_name,
          last_name,
          department,
          designation,
          ldapDn,
          ldapProviderId
        ],
        { isWrite: true }
      );
      userId = insertResult.rows[0].user_id;
      logLdapEvent('info', 'LDAP user provisioned', { userId, username, ldapProviderId });
    }

    await syncUserRoleGroups(userId, groups || [], ldapProviderId);

    await query('COMMIT', [], { isWrite: true });
    return fetchUserWithRoles(userId);
  } catch (error) {
    await query('ROLLBACK', [], { isWrite: true }).catch(() => {});
    logger.error('LDAP user provisioning failed', { username, ldapProviderId, error: error.message });
    throw error;
  }
};

const deactivateUser = async (userId, reason = 'ldap_deprovision') => {
  await query(
    `UPDATE users SET user_active_status = false, updated_at = CURRENT_TIMESTAMP WHERE user_id = $1`,
    [userId],
    { isWrite: true }
  );

  await query(
    `UPDATE user_sessions SET is_active = false, revoked = true, last_seen = CURRENT_TIMESTAMP
     WHERE user_id = $1 AND is_active = true`,
    [userId],
    { isWrite: true }
  );

  logLdapEvent('warn', 'LDAP user deactivated', { userId, reason });
};

module.exports = {
  fetchUserWithRoles,
  findUserByLdapDn,
  findUserByUsername,
  findExistingUserForProvision,
  provisionUserFromLdap,
  deactivateUser,
  assignUserRole,
  syncUserRoleGroups
};
