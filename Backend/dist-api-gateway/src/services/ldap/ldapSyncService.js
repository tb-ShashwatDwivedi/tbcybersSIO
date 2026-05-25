const { query } = require('../../database/db');
const {
  withLdapClient,
  bindServiceAccount,
  searchEntries
} = require('../../ldap/connectionManager');
const { assertLdapConfigured, getLdapConfig } = require('../../ldap/config');
const { mapLdapEntryToUser } = require('../../ldap/attributeMapper');
const { resolveRolesFromMemberOf, groupCnFromDn } = require('../../ldap/roleMapper');
const {
  startSyncAudit,
  completeSyncAudit,
  failSyncAudit,
  logLdapEvent
} = require('./ldapAuditService');
const {
  provisionUserFromLdap,
  deactivateUser,
  findUserByLdapDn
} = require('./ldapProvisioningService');

const USER_SYNC_ATTRS = [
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

const GROUP_SYNC_ATTRS = ['dn', 'cn', 'description'];

/**
 * Sync LDAP users into local users table.
 */
const syncUsers = async (triggeredBy = 'api') => {
  const config = assertLdapConfigured();
  const { auditId } = await startSyncAudit('users', triggeredBy);

  const summary = {
    status: 'success',
    recordsProcessed: 0,
    recordsCreated: 0,
    recordsUpdated: 0,
    recordsDeactivated: 0
  };

  const seenDns = new Set();

  try {
    const entries = await withLdapClient(async (client) => {
      await bindServiceAccount(client, config);
      return searchEntries(
        client,
        config.userSearchBase,
        config.userSyncFilter,
        USER_SYNC_ATTRS
      );
    });

    for (const entry of entries) {
      summary.recordsProcessed += 1;
      const { emailDomain } = getLdapConfig();
      const ldapUser = mapLdapEntryToUser(entry, { emailDomain });
      if (!ldapUser.username || !ldapUser.email) continue;

      seenDns.add(ldapUser.ldap_dn);

      if (ldapUser.disabled) {
        const existing = ldapUser.ldap_dn
          ? await findUserByLdapDn(ldapUser.ldap_dn)
          : null;
        if (existing) {
          await deactivateUser(existing.user_id, 'ldap_account_disabled');
          summary.recordsDeactivated += 1;
        }
        continue;
      }

      const { platformRole } = resolveRolesFromMemberOf(
        entry.memberOf || ldapUser.groups
      );

      const before = ldapUser.ldap_dn ? await findUserByLdapDn(ldapUser.ldap_dn) : null;
      await provisionUserFromLdap(ldapUser, platformRole);

      if (!before) summary.recordsCreated += 1;
      else summary.recordsUpdated += 1;
    }

    await deprovisionMissingLdapUsers(seenDns, summary);

    await completeSyncAudit(auditId, summary);
    logLdapEvent('info', 'LDAP user sync finished', summary);

    return { success: true, message: 'LDAP users synchronized', summary };
  } catch (error) {
    await failSyncAudit(auditId, error.message);
    const err = new Error(`LDAP user sync failed: ${error.message}`);
    err.status = error.status || 500;
    throw err;
  }
};

/**
 * Deactivate local LDAP-linked users no longer returned by directory sync.
 */
const deprovisionMissingLdapUsers = async (seenDns, summary) => {
  const result = await query(
    `SELECT user_id, ldap_dn FROM users
     WHERE ldap_dn IS NOT NULL AND is_deleted = false AND user_active_status = true`
  );

  for (const row of result.rows) {
    if (!seenDns.has(row.ldap_dn)) {
      await deactivateUser(row.user_id, 'ldap_user_removed');
      summary.recordsDeactivated += 1;
    }
  }
};

/**
 * Sync LDAP groups into role_groups and role_group_mappings.
 */
const syncGroups = async (triggeredBy = 'api') => {
  const config = assertLdapConfigured();
  const { roleMapping } = getLdapConfig();
  const { auditId } = await startSyncAudit('groups', triggeredBy);

  const summary = {
    status: 'success',
    recordsProcessed: 0,
    recordsCreated: 0,
    recordsUpdated: 0,
    recordsDeactivated: 0
  };

  try {
    const entries = await withLdapClient(async (client) => {
      await bindServiceAccount(client, config);
      return searchEntries(
        client,
        config.groupSearchBase,
        config.groupSyncFilter,
        GROUP_SYNC_ATTRS
      );
    });

    for (const entry of entries) {
      summary.recordsProcessed += 1;
      const groupName = entry.cn || groupCnFromDn(entry.dn);
      if (!groupName) continue;

      const groupResult = await query(
        `INSERT INTO role_groups (group_name, ldap_dn)
         VALUES ($1, $2)
         ON CONFLICT (group_name)
         DO UPDATE SET ldap_dn = EXCLUDED.ldap_dn
         RETURNING group_id, group_name`,
        [groupName, entry.dn || null],
        { isWrite: true }
      );

      const platformRole = roleMapping[groupName];
      if (platformRole) {
        const roleResult = await query(
          `INSERT INTO roles (role_name)
           VALUES ($1)
           ON CONFLICT (role_name) DO UPDATE SET role_name = EXCLUDED.role_name
           RETURNING role_id`,
          [platformRole],
          { isWrite: true }
        );

        await query(
          `INSERT INTO role_group_mappings (group_id, role_id)
           VALUES ($1, $2)
           ON CONFLICT DO NOTHING`,
          [groupResult.rows[0].group_id, roleResult.rows[0].role_id],
          { isWrite: true }
        );
      }

      summary.recordsUpdated += 1;
    }

    await completeSyncAudit(auditId, summary);
    logLdapEvent('info', 'LDAP group sync finished', summary);

    return { success: true, message: 'LDAP groups synchronized', summary };
  } catch (error) {
    await failSyncAudit(auditId, error.message);
    const err = new Error(`LDAP group sync failed: ${error.message}`);
    err.status = error.status || 500;
    throw err;
  }
};

module.exports = {
  syncUsers,
  syncGroups
};
