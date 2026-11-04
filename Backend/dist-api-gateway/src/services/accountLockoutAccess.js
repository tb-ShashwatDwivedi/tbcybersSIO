const { getUserTypeFromRoles, isSuperAdminFromRoles } = require('./platformLicenseRoleValidation');
const accountLockout = require('./accountLockout.service');

const deny = (status, code, message) => {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  return err;
};

const assertSuperAdminForLockoutPolicyConfig = async (roles, auditMeta = {}) => {
  const isSuperAdmin = await isSuperAdminFromRoles(roles || []);
  if (!isSuperAdmin) {
    await accountLockout.logLockoutPolicyDenied(auditMeta);
    throw deny(
      403,
      'SUPERADMIN_REQUIRED',
      'Super administrator access required for account lockout policy configuration'
    );
  }
};

const assertAdminForAccountLockManagement = async (roles, auditMeta = {}) => {
  const roleList = roles || [];
  const { isAdmin } = await getUserTypeFromRoles(roleList);
  const isSuperAdmin = await isSuperAdminFromRoles(roleList);
  if (!isAdmin && !isSuperAdmin) {
    await accountLockout.writeLockoutAudit({
      event: 'ACCOUNT_UNLOCK_DENIED',
      statusCode: 403,
      metadata: { outcome: 'denied', reason: 'ADMIN_REQUIRED' },
      ...auditMeta,
    });
    throw deny(403, 'ADMIN_REQUIRED', 'Admin role required to manage account lockout');
  }
};

module.exports = {
  assertSuperAdminForLockoutPolicyConfig,
  assertAdminForAccountLockManagement,
};
