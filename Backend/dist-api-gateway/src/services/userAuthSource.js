const { query } = require('../database/db');

const isLdapManagedUser = (user) => {
  if (!user) return false;
  const provider =
    user.ldap_provider_id != null ? String(user.ldap_provider_id).trim() : '';
  const dn = user.ldap_dn != null ? String(user.ldap_dn).trim() : '';
  return provider.length > 0 || dn.length > 0;
};

const isLdapManagedUserId = async (userId, userHint = null) => {
  if (isLdapManagedUser(userHint)) return true;
  if (!userId) return false;
  const result = await query(
    `SELECT ldap_provider_id, ldap_dn FROM users WHERE user_id = $1 LIMIT 1`,
    [userId]
  );
  return isLdapManagedUser(result.rows[0]);
};

module.exports = {
  isLdapManagedUser,
  isLdapManagedUserId,
};
