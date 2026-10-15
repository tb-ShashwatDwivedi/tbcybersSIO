jest.mock('../database/db', () => ({
  query: jest.fn(),
}));

jest.mock('./auditLog', () => ({
  insertLog: jest.fn().mockResolvedValue(undefined),
}));

const { query } = require('../database/db');
const {
  updateAccountLockoutPolicy,
  getAccountLockoutPolicy,
  invalidatePolicyCache,
} = require('./accountLockout.service');

describe('accountLockout policy (superadmin configuration surface)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    invalidatePolicyCache();
    query.mockImplementation(async (sql) => {
      if (String(sql).includes('FROM security_settings')) {
        return { rows: [] };
      }
      return { rows: [] };
    });
  });

  test('superadmin policy payload enables permanent lockout mode', async () => {
    query.mockImplementation(async (sql) => {
      if (String(sql).includes('FROM security_settings')) {
        return { rows: [] };
      }
      if (String(sql).includes('INSERT INTO security_settings')) {
        return { rows: [] };
      }
      return { rows: [] };
    });

    const policy = await updateAccountLockoutPolicy({
      enabled: true,
      lockoutType: 'permanent',
      permanentEnabled: true,
      temporaryEnabled: false,
      maxFailedAttempts: 3,
      attemptWindowMinutes: 10,
    });

    expect(policy.permanentEnabled).toBe(true);
    expect(policy.temporaryEnabled).toBe(false);
    expect(policy.lockoutType).toBe('permanent');
    expect(policy.maxFailedAttempts).toBe(3);
  });

  test('policy read includes escalation and window settings', async () => {
    query.mockResolvedValueOnce({
      rows: [
        { setting_name: 'account_lockout_enabled', setting_value: 'true' },
        { setting_name: 'account_lockout_mode', setting_value: 'both' },
        { setting_name: 'account_lockout_max_attempts', setting_value: '4' },
        { setting_name: 'account_lockout_attempt_window_minutes', setting_value: '20' },
        { setting_name: 'account_lockout_duration_minutes', setting_value: '30' },
        { setting_name: 'account_lockout_permanent_escalation_attempts', setting_value: '8' },
        { setting_name: 'account_lockout_permanent_escalation_window_minutes', setting_value: '90' },
      ],
    });

    const policy = await getAccountLockoutPolicy();
    expect(policy.lockoutType).toBe('both');
    expect(policy.attemptWindowMinutes).toBe(20);
    expect(policy.permanentEscalationAttempts).toBe(8);
    expect(policy.permanentEscalationWindowMinutes).toBe(90);
  });
});
