jest.mock('../database/db', () => ({
  query: jest.fn(),
}));

const { query } = require('../database/db');
const {
  evaluatePasswordExpiration,
  getPasswordExpiryDate,
  invalidatePolicyCache,
} = require('./passwordExpiration.service');

describe('passwordExpiration.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    invalidatePolicyCache();
  });

  test('ldap-managed user is exempt from expiration', async () => {
    query.mockResolvedValue({ rows: [] });

    const result = await evaluatePasswordExpiration({
      user_id: 'u-ldap',
      ldap_provider_id: 'tech-bridge',
      ldap_dn: 'CN=user,DC=example,DC=com',
      created_at: new Date('2020-01-01'),
    });
    expect(result.applies).toBe(false);
    expect(result.ldapManaged).toBe(true);
    expect(result.expired).toBe(false);
  });

  test('super admin is exempt from expiration', async () => {
    query.mockImplementation(async (sql) => {
      if (String(sql).includes('super_admin')) {
        return { rowCount: 1, rows: [{}] };
      }
      if (String(sql).includes('security_settings')) {
        return {
          rows: [
            { setting_name: 'password_expiration_enabled', setting_value: 'true' },
            { setting_name: 'password_validity_days', setting_value: '30' },
          ],
        };
      }
      return { rows: [] };
    });

    const result = await evaluatePasswordExpiration({
      user_id: 'u1',
      created_at: new Date('2020-01-01'),
    });
    expect(result.exempt).toBe(true);
    expect(result.expired).toBe(false);
  });

  test('expiry date uses validity days from policy', () => {
    const changedAt = new Date('2025-01-01T00:00:00Z');
    const user = { password_changed_at: changedAt, created_at: changedAt };
    const policy = { validityDays: 90 };
    const expiresAt = getPasswordExpiryDate(user, policy);
    expect(expiresAt.getTime()).toBe(changedAt.getTime() + 90 * 24 * 60 * 60 * 1000);
  });

  test('local user past validity is expired when policy enabled', async () => {
    query.mockImplementation(async (sql) => {
      if (String(sql).includes('super_admin')) {
        return { rowCount: 0, rows: [] };
      }
      if (String(sql).includes('security_settings')) {
        return {
          rows: [
            { setting_name: 'password_expiration_enabled', setting_value: 'true' },
            { setting_name: 'password_validity_days', setting_value: '30' },
          ],
        };
      }
      if (String(sql).includes('ldap_provider_id')) {
        return { rows: [{ ldap_provider_id: '', ldap_dn: '' }] };
      }
      return { rows: [] };
    });

    const result = await evaluatePasswordExpiration({
      user_id: 'u-local',
      created_at: new Date('2020-01-01'),
    });
    expect(result.applies).toBe(true);
    expect(result.expired).toBe(true);
  });

  test('loads password dates from DB when missing on user (login safety)', async () => {
    query.mockImplementation(async (sql) => {
      if (String(sql).includes('super_admin')) {
        return { rowCount: 0, rows: [] };
      }
      if (String(sql).includes('security_settings')) {
        return {
          rows: [
            { setting_name: 'password_expiration_enabled', setting_value: 'true' },
            { setting_name: 'password_validity_days', setting_value: '30' },
          ],
        };
      }
      if (String(sql).includes('ldap_provider_id')) {
        return { rows: [{ ldap_provider_id: '', ldap_dn: '' }] };
      }
      if (String(sql).includes('password_changed_at, created_at')) {
        return {
          rows: [{ password_changed_at: null, created_at: new Date('2020-01-01') }],
        };
      }
      return { rows: [] };
    });

    const result = await evaluatePasswordExpiration({ user_id: 'u-local' });
    expect(result.applies).toBe(true);
    expect(result.expired).toBe(true);
  });
});
