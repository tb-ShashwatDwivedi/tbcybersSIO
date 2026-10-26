jest.mock('../database/db', () => ({
  query: jest.fn(),
}));

jest.mock('./auditLog', () => ({
  insertLog: jest.fn().mockResolvedValue(undefined),
}));

const { query } = require('../database/db');
const auditLog = require('./auditLog');
const {
  isLockedRow,
  isPermanentLockRow,
  describeLockState,
  getIndependentLoginBlockReasons,
  adminUnlockUser,
  invalidatePolicyCache,
  LOCK_TYPE_PERMANENT,
  LOCK_TYPE_TEMPORARY,
} = require('./accountLockout.service');

describe('accountLockout.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    invalidatePolicyCache();
  });

  test('isLockedRow handles timed and permanent locks', () => {
    const future = new Date(Date.now() + 60_000);
    const past = new Date(Date.now() - 60_000);
    expect(isLockedRow({ locked_until: future })).toBe(true);
    expect(isLockedRow({ locked_until: past })).toBe(false);
    expect(isLockedRow({ locked_until: 'infinity' })).toBe(true);
    expect(isLockedRow({ locked_until: null })).toBe(false);
    expect(
      isPermanentLockRow({ locked_until: 'infinity', account_lock_type: LOCK_TYPE_PERMANENT })
    ).toBe(true);
  });

  test('permanent lock does not expire when locked_until is in the past but type is permanent', () => {
    const past = new Date(Date.now() - 60_000);
    const row = {
      locked_until: past,
      account_lock_type: LOCK_TYPE_PERMANENT,
    };
    expect(isPermanentLockRow(row)).toBe(true);
    expect(describeLockState(row).locked).toBe(true);
    expect(describeLockState(row).lockType).toBe(LOCK_TYPE_PERMANENT);
  });

  test('reactivation returns remaining auth blocks without clearing them', async () => {
    query.mockResolvedValueOnce({
      rows: [
        {
          user_id: 'u1',
          user_name: 'locked-user',
          locked_until: 'infinity',
          account_lock_type: LOCK_TYPE_PERMANENT,
          failed_login_attempts: 5,
          user_active_status: true,
          password_expired: true,
          external_directory_blocked: false,
        },
      ],
    });
    query.mockResolvedValue({ rowCount: 1, rows: [] });

    const result = await adminUnlockUser('u1', {
      actorUserId: 'admin-1',
      actorUsername: 'admin',
      mfaStepUpVerified: true,
      reason: 'verified identity',
    });

    expect(result.unlocked).toBe(true);
    expect(result.remainingAuthBlocks).toContain('PASSWORD_EXPIRED');
    expect(auditLog.insertLog).toHaveBeenCalledWith(
      expect.objectContaining({
        metadata: expect.objectContaining({
          event: 'ACCOUNT_PERMANENT_LOCK_REACTIVATED',
          recoveryMethod: 'permanent_admin_recovery',
          outcome: 'success',
        }),
      })
    );
  });

  test('admin can unlock permanently locked account without MFA', async () => {
    query.mockResolvedValueOnce({
      rows: [
        {
          user_id: 'u1',
          user_name: 'locked-user',
          locked_until: 'infinity',
          account_lock_type: LOCK_TYPE_PERMANENT,
          failed_login_attempts: 5,
          user_active_status: true,
          password_expired: false,
          external_directory_blocked: false,
        },
      ],
    });
    query.mockResolvedValue({ rowCount: 1, rows: [] });

    const result = await adminUnlockUser('u1', { actorUserId: 'admin-1' });
    expect(result.unlocked).toBe(true);
  });

  test('temporary unlock clears lock state', async () => {
    const until = new Date(Date.now() + 60_000).toISOString();
    query.mockResolvedValueOnce({
      rows: [
        {
          user_id: 'u1',
          user_name: 'temp-locked',
          locked_until: until,
          account_lock_type: LOCK_TYPE_TEMPORARY,
          failed_login_attempts: 5,
          user_active_status: true,
          password_expired: false,
          external_directory_blocked: false,
        },
      ],
    });
    query.mockResolvedValue({ rowCount: 1, rows: [] });

    const result = await adminUnlockUser('u1', {
      actorUserId: 'admin-1',
    });
    expect(result.recoveryMethod).toBe('temporary_admin_unlock');
  });

  test('getIndependentLoginBlockReasons includes external directory restriction', () => {
    expect(
      getIndependentLoginBlockReasons({
        user_active_status: true,
        password_expired: false,
        external_directory_blocked: true,
      })
    ).toEqual(['EXTERNAL_DIRECTORY_RESTRICTION']);
  });
});
