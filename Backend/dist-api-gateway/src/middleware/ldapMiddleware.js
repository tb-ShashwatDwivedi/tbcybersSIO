const { isLdapAuthConfigured } = require('../ldap/config');

/**
 * Ensure LDAP env configuration is present before LDAP endpoints run.
 */
const requireLdapConfigured = (req, res, next) => {
  if (!isLdapAuthConfigured()) {
    return res.status(503).json({
      success: false,
      error: 'LDAP is not configured',
      code: 'LDAP_NOT_CONFIGURED'
    });
  }
  return next();
};

module.exports = {
  requireLdapConfigured
};
