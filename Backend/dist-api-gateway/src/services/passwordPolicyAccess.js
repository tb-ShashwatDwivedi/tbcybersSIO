const { getUserTypeFromRoles, isSuperAdminFromRoles } = require('./platformLicenseRoleValidation');

const deny = (status, code, message) => {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  return err;
};

const assertAdminForPasswordPolicyConfig = async (roles) => {
  const roleList = roles || [];
  const { isAdmin } = await getUserTypeFromRoles(roleList);
  const isSuperAdmin = await isSuperAdminFromRoles(roleList);
  if (!isAdmin && !isSuperAdmin) {
    throw deny(
      403,
      'ADMIN_REQUIRED',
      'Administrator access required to configure password expiration'
    );
  }
};

module.exports = {
  assertAdminForPasswordPolicyConfig,
};
