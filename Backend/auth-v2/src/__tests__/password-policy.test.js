import { jest } from '@jest/globals';

const verifyPassword = jest.fn();
jest.unstable_mockModule('../lib/password.js', () => ({
  verifyPassword,
}));

const {
  getPasswordPolicyFromTenantSettings,
  validatePasswordComplexity,
  isPasswordExpired,
  mergePasswordPolicySettings,
} = await import('../lib/password-policy.js');

describe('password-policy', () => {
  test('uses env defaults when settings missing', () => {
    const policy = getPasswordPolicyFromTenantSettings(null);
    expect(policy.complexity.enabled).toBe(true);
    expect(policy.complexity.min_length).toBe(12);
    expect(policy.rotation.enabled).toBe(false);
  });

  test('validatePasswordComplexity enforces min length', () => {
    const policy = getPasswordPolicyFromTenantSettings(null);
    const weak = validatePasswordComplexity('short', policy, {});
    expect(weak.ok).toBe(false);
    const strong = validatePasswordComplexity('LongEnough1!', policy, {
      username: 'nobody',
      email: 'x@y.co',
    });
    expect(strong.ok).toBe(true);
  });

  test('isPasswordExpired when beyond max age', () => {
    const rotation = { enabled: true, max_age_days: 90 };
    const now = new Date('2026-01-01T00:00:00Z');
    const recent = { password_changed_at: '2025-12-01T00:00:00Z' };
    const stale = { password_changed_at: '2025-01-01T00:00:00Z' };
    expect(isPasswordExpired(recent, rotation, now)).toBe(false);
    expect(isPasswordExpired(stale, rotation, now)).toBe(true);
  });

  test('mergePasswordPolicySettings deep-merges complexity', () => {
    const merged = mergePasswordPolicySettings(
      { complexity: { min_length: 10 } },
      { complexity: { require_special: false } }
    );
    expect(merged.complexity.min_length).toBe(10);
    expect(merged.complexity.require_special).toBe(false);
  });
});
