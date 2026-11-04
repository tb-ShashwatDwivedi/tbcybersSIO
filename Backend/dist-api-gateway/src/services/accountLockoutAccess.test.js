jest.mock('./platformLicenseRoleValidation', () => ({
  getUserTypeFromRoles: jest.fn(),
  isSuperAdminFromRoles: jest.fn().mockResolvedValue(false),
}));

jest.mock('./accountLockout.service', () => ({
  logLockoutPolicyDenied: jest.fn().mockResolvedValue(undefined),
  writeLockoutAudit: jest.fn().mockResolvedValue(undefined),
}));

const {
  getUserTypeFromRoles,
  isSuperAdminFromRoles,
} = require('./platformLicenseRoleValidation');
const accountLockout = require('./accountLockout.service');
const {
  assertSuperAdminForLockoutPolicyConfig,
  assertAdminForAccountLockManagement,
} = require('./accountLockoutAccess');

describe('accountLockoutAccess', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    isSuperAdminFromRoles.mockResolvedValue(false);
  });

  test('superadmin can read and manage lockout policy settings', async () => {
    isSuperAdminFromRoles.mockResolvedValue(true);
    await expect(assertSuperAdminForLockoutPolicyConfig(['super_admin'], {})).resolves.toBeUndefined();
    expect(accountLockout.logLockoutPolicyDenied).not.toHaveBeenCalled();
  });

  test('regular admin cannot read or change lockout settings', async () => {
    isSuperAdminFromRoles.mockResolvedValue(false);
    await expect(assertSuperAdminForLockoutPolicyConfig(['admin'], {})).rejects.toMatchObject({
      code: 'SUPERADMIN_REQUIRED',
      status: 403,
    });
    expect(accountLockout.logLockoutPolicyDenied).toHaveBeenCalled();
  });

  test('ordinary user cannot read or change lockout settings', async () => {
    isSuperAdminFromRoles.mockResolvedValue(false);
    await expect(assertSuperAdminForLockoutPolicyConfig(['125'], {})).rejects.toMatchObject({
      code: 'SUPERADMIN_REQUIRED',
    });
  });

  test('authorized admin can lock and unlock accounts', async () => {
    getUserTypeFromRoles.mockResolvedValue({ isAdmin: true });
    await expect(assertAdminForAccountLockManagement(['admin'], {})).resolves.toBeUndefined();
  });

  test('superadmin can lock and unlock accounts', async () => {
    getUserTypeFromRoles.mockResolvedValue({ isAdmin: false });
    isSuperAdminFromRoles.mockResolvedValue(true);
    await expect(assertAdminForAccountLockManagement(['125'], {})).resolves.toBeUndefined();
  });

  test('unauthorized user cannot lock or unlock accounts', async () => {
    getUserTypeFromRoles.mockResolvedValue({ isAdmin: false });
    isSuperAdminFromRoles.mockResolvedValue(false);
    await expect(assertAdminForAccountLockManagement(['user'], { targetUserId: 'u1' })).rejects.toMatchObject({
      code: 'ADMIN_REQUIRED',
      status: 403,
    });
    expect(accountLockout.writeLockoutAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'ACCOUNT_UNLOCK_DENIED',
        metadata: expect.objectContaining({ outcome: 'denied' }),
      })
    );
  });
});
