import { jest } from '@jest/globals';

jest.unstable_mockModule('../config/env.js', () => ({
  env: {
    defaultSessionIdleTimeoutSeconds: 1800,
    defaultMaxConcurrentSessions: 5,
  },
}));

const { getSessionPolicyFromTenantSettings, isSessionIdle } = await import('../lib/session-policy.js');

describe('session-policy', () => {
  test('uses env defaults when settings missing', () => {
    expect(getSessionPolicyFromTenantSettings(null)).toEqual({
      idleTimeoutSeconds: 1800,
      maxConcurrentSessions: 5,
    });
  });

  test('reads tenant.settings.session', () => {
    expect(
      getSessionPolicyFromTenantSettings({
        session: { idle_timeout_seconds: 600, max_concurrent_sessions: 2 },
      })
    ).toEqual({
      idleTimeoutSeconds: 600,
      maxConcurrentSessions: 2,
    });
  });

  test('isSessionIdle when beyond timeout', () => {
    const now = new Date('2026-01-01T12:00:00Z');
    const recent = new Date('2026-01-01T11:45:00Z');
    const stale = new Date('2026-01-01T11:00:00Z');
    expect(isSessionIdle(recent, 1800, now)).toBe(false);
    expect(isSessionIdle(stale, 1800, now)).toBe(true);
  });
});
