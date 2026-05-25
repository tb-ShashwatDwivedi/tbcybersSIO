const { testLdapConnection } = require('../ldap/connectionManager');
const { syncUsers, syncGroups } = require('../services/ldap/ldapSyncService');
const { logLdapEvent } = require('../services/ldap/ldapAuditService');

const ldapController = {};

ldapController.testConnection = async (req, res) => {
  const result = await testLdapConnection();
  logLdapEvent('info', 'LDAP connection test succeeded', {
    triggeredBy: req.user?.username || 'anonymous'
  });
  res.json(result);
};

ldapController.syncUsers = async (req, res) => {
  const triggeredBy =
    req.body?.triggeredBy || req.user?.username || req.user?.user_id || 'api';
  const result = await syncUsers(triggeredBy);
  res.json(result);
};

ldapController.syncGroups = async (req, res) => {
  const triggeredBy =
    req.body?.triggeredBy || req.user?.username || req.user?.user_id || 'api';
  const result = await syncGroups(triggeredBy);
  res.json(result);
};

module.exports = ldapController;
