import { jest } from '@jest/globals';

const query = jest.fn();
const verifyAccessToken = jest.fn();

const touchSessionActivity = jest.fn().mockResolvedValue(undefined);
const assertSessionNotIdle = jest.fn().mockResolvedValue({ idleTimeoutSeconds: 1800 });

jest.unstable_mockModule('../config/env.js', () => ({
  env: {
    pgSchema: 'cybersio',
    nodeEnv: 'test',
    serverType: 'http',
    jwtAccessTtlSeconds: 900,
    jwtRefreshTtlSeconds: 604800,
    cookieSameSite: 'lax',
    cookieDomain: '',
  },
}));
jest.unstable_mockModule('../database/pool.js', () => ({ query }));
jest.unstable_mockModule('../lib/tokens.js', () => ({ verifyAccessToken }));
jest.unstable_mockModule('../repositories/session.repository.js', () => ({
  touchSessionActivity,
}));
jest.unstable_mockModule('../lib/session-guard.js', () => ({
  assertSessionNotIdle,
}));

const { authenticate } = await import('../middleware/authenticate.js');
const { ACCESS_COOKIE } = await import('../lib/auth-cookies.js');

const activeSession = {
  id: 'sess-1',
  user_id: 'user-1',
  tenant_id: 'ten-1',
  status: 'active',
  mfa_verified: true,
  expires_at: new Date(Date.now() + 60_000).toISOString(),
  last_activity_at: new Date().toISOString(),
  tenant_settings: {},
  username: 'admin',
  email: 'admin@example.com',
  display_name: 'Admin',
  user_status: 'active',
};

function run(req) {
  return new Promise((resolve) => {
    authenticate(req, {}, (err) => resolve({ err, req }));
  });
}

describe('authenticate dual transport', () => {
  beforeEach(() => {
    query.mockReset();
    verifyAccessToken.mockReset();
    touchSessionActivity.mockClear();
    assertSessionNotIdle.mockClear();
    verifyAccessToken.mockReturnValue({ jti: 'jti-1' });
    query.mockResolvedValue({ rows: [activeSession] });
  });

  test('accepts Bearer token', async () => {
    const { err, req } = await run({
      headers: { authorization: 'Bearer access.jwt' },
    });
    expect(err).toBeUndefined();
    expect(verifyAccessToken).toHaveBeenCalledWith('access.jwt');
    expect(req.user.id).toBe('user-1');
  });

  test('accepts access cookie when no Bearer', async () => {
    const { err, req } = await run({
      headers: { cookie: `${ACCESS_COOKIE}=cookie.jwt` },
    });
    expect(err).toBeUndefined();
    expect(verifyAccessToken).toHaveBeenCalledWith('cookie.jwt');
    expect(req.user.id).toBe('user-1');
  });

  test('Bearer wins when both present', async () => {
    const { err } = await run({
      headers: {
        authorization: 'Bearer header.jwt',
        cookie: `${ACCESS_COOKIE}=cookie.jwt`,
      },
    });
    expect(err).toBeUndefined();
    expect(verifyAccessToken).toHaveBeenCalledWith('header.jwt');
  });

  test('rejects when neither Bearer nor cookie', async () => {
    const { err } = await run({ headers: {} });
    expect(err).toBeTruthy();
    expect(err.message).toBe('Missing access token');
    expect(err.statusCode).toBe(401);
  });
});
