const jwt = require('jsonwebtoken');
const {
  ACCESS_COOKIE,
  getAccessTokenFromReq,
  stripAuthTokensFromPayload,
  sendAuthJson,
} = require('./authCookies');

describe('authCookies', () => {
  const originalEnv = process.env.AUTH_TOKENS_IN_BODY;

  afterEach(() => {
    if (originalEnv === undefined) {
      delete process.env.AUTH_TOKENS_IN_BODY;
    } else {
      process.env.AUTH_TOKENS_IN_BODY = originalEnv;
    }
  });

  it('reads access token from HttpOnly cookie name', () => {
    const token = jwt.sign({ sub: '1' }, 'secret', { expiresIn: '5m' });
    const req = {
      headers: {
        cookie: `${ACCESS_COOKIE}=${token}`,
      },
    };
    expect(getAccessTokenFromReq(req)).toBe(token);
  });

  it('strips tokens from payload when AUTH_TOKENS_IN_BODY is false', () => {
    process.env.AUTH_TOKENS_IN_BODY = 'false';
    const out = stripAuthTokensFromPayload({
      message: 'ok',
      token: 'a',
      refreshToken: 'b',
      user: { user_id: '1' },
    });
    expect(out.token).toBeUndefined();
    expect(out.refreshToken).toBeUndefined();
    expect(out.user).toEqual({ user_id: '1' });
  });

  it('sendAuthJson sets Set-Cookie and omits tokens from body', () => {
    process.env.AUTH_TOKENS_IN_BODY = 'false';
    process.env.AUTH_COOKIE_SECURE = 'false';
    const access = jwt.sign({ sub: '1' }, 'secret', { expiresIn: '5m' });
    const refresh = jwt.sign({ sub: '1' }, 'secret', { expiresIn: '1d' });
    const req = { headers: {}, secure: false };
    const res = {
      statusCode: 200,
      headers: {},
      status(code) {
        this.statusCode = code;
        return this;
      },
      setHeader(name, value) {
        this.headers[name] = value;
      },
      getHeader(name) {
        return this.headers[name];
      },
      json(body) {
        this.body = body;
      },
    };

    sendAuthJson(res, req, { token: access, refreshToken: refresh, user: { user_id: '1' } });

    const cookies = res.headers['Set-Cookie'];
    expect(Array.isArray(cookies)).toBe(true);
    expect(cookies.some((c) => c.includes('HttpOnly'))).toBe(true);
    expect(res.body.token).toBeUndefined();
    expect(res.body.user).toEqual({ user_id: '1' });
  });
});
