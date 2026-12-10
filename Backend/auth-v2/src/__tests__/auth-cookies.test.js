import { jest } from '@jest/globals';

jest.unstable_mockModule('../config/env.js', () => ({
  env: {
    nodeEnv: 'test',
    serverType: 'http',
    jwtAccessTtlSeconds: 900,
    jwtRefreshTtlSeconds: 604800,
    cookieSameSite: 'lax',
    cookieDomain: '',
    authV2Sso: false,
    authV2AccessCookie: 'cybersio_v2_access_token',
    authV2RefreshCookie: 'cybersio_v2_refresh_token',
  },
}));

const { env } = await import('../config/env.js');
const {
  parseCookies,
  getAccessTokenFromRequest,
  getRefreshTokenFromRequest,
  setAuthCookies,
  clearAuthCookies,
  ACCESS_COOKIE,
  REFRESH_COOKIE,
} = await import('../lib/auth-cookies.js');

function mockRes() {
  const headers = {};
  return {
    headers,
    getHeader(name) {
      return headers[name.toLowerCase()];
    },
    setHeader(name, value) {
      headers[name.toLowerCase()] = value;
    },
  };
}

describe('auth-cookies', () => {
  test('parseCookies decodes values', () => {
    expect(parseCookies(`${ACCESS_COOKIE}=a%2Fb; ${REFRESH_COOKIE}=r1`)).toEqual({
      [ACCESS_COOKIE]: 'a/b',
      [REFRESH_COOKIE]: 'r1',
    });
  });

  test('getAccessTokenFromRequest prefers Bearer over cookie', () => {
    const req = {
      headers: {
        authorization: 'Bearer from-header',
        cookie: `${ACCESS_COOKIE}=from-cookie`,
      },
    };
    expect(getAccessTokenFromRequest(req)).toBe('from-header');
  });

  test('getAccessTokenFromRequest prefers the v2 cookie over Bearer when SSO is on', () => {
    env.authV2Sso = true;
    const req = {
      headers: {
        authorization: 'Bearer gateway-jwt',
        cookie: 'cybersio_v2_access_token=v2-jwt',
      },
    };
    expect(getAccessTokenFromRequest(req)).toBe('v2-jwt');
    env.authV2Sso = false;
  });

  test('getAccessTokenFromRequest falls back to cookie', () => {
    const req = { headers: { cookie: `${ACCESS_COOKIE}=cookie-jwt` } };
    expect(getAccessTokenFromRequest(req)).toBe('cookie-jwt');
  });

  test('getRefreshTokenFromRequest prefers body over cookie', () => {
    const req = {
      body: { refreshToken: 'body-r' },
      headers: { cookie: `${REFRESH_COOKIE}=cookie-r` },
    };
    expect(getRefreshTokenFromRequest(req)).toBe('body-r');
  });

  test('getRefreshTokenFromRequest falls back to cookie', () => {
    const req = {
      body: {},
      headers: { cookie: `${REFRESH_COOKIE}=cookie-r` },
    };
    expect(getRefreshTokenFromRequest(req)).toBe('cookie-r');
  });

  test('setAuthCookies writes both Set-Cookie lines', () => {
    const res = mockRes();
    setAuthCookies(res, { accessToken: 'a.jwt', refreshToken: 'opaque' });
    const lines = res.getHeader('set-cookie');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain(`${ACCESS_COOKIE}=a.jwt`);
    expect(lines[0]).toContain('HttpOnly');
    expect(lines[0]).toContain('Max-Age=900');
    expect(lines[1]).toContain(`${REFRESH_COOKIE}=opaque`);
    expect(lines[1]).toContain('Max-Age=604800');
  });

  test('access cookie Max-Age uses COOKIE_ACCESS_TTL_SECONDS', async () => {
    jest.resetModules();
    jest.unstable_mockModule('../config/env.js', () => ({
      env: {
        nodeEnv: 'test',
        serverType: 'http',
        jwtAccessTtlSeconds: 60,
        jwtRefreshTtlSeconds: 604800,
        cookieAccessTtlSeconds: 604800,
        cookieSameSite: 'lax',
        cookieDomain: '',
      },
    }));
    const { setAuthCookies: setCookies, ACCESS_COOKIE: accessName } = await import('../lib/auth-cookies.js');
    const res = mockRes();
    setCookies(res, { accessToken: 'a.jwt', refreshToken: 'opaque' });
    const lines = res.getHeader('set-cookie');
    expect(lines[0]).toContain(`${accessName}=a.jwt`);
    expect(lines[0]).toContain('Max-Age=604800');
    expect(lines[1]).toContain('Max-Age=604800');
  });

  test('clearAuthCookies expires both cookies', () => {
    const res = mockRes();
    clearAuthCookies(res);
    const lines = res.getHeader('set-cookie');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain('Max-Age=0');
    expect(lines[1]).toContain('Max-Age=0');
  });

  test('sendAuthPayload strips tokens when AUTH_RETURN_TOKENS_IN_BODY is false', async () => {
    jest.resetModules();
    jest.unstable_mockModule('../config/env.js', () => ({
      env: {
        nodeEnv: 'test',
        serverType: 'http',
        jwtAccessTtlSeconds: 900,
        jwtRefreshTtlSeconds: 604800,
        cookieSameSite: 'lax',
        cookieDomain: '',
        authReturnTokensInBody: false,
      },
    }));
    const { sendAuthPayload } = await import('../lib/auth-cookies.js');
    const res = mockRes();
    const out = sendAuthPayload(res, {
      accessToken: 'a',
      refreshToken: 'r',
      expiresIn: 900,
    });
    expect(out).toEqual({ expiresIn: 900 });
    expect(res.getHeader('set-cookie')).toHaveLength(2);
  });
});
