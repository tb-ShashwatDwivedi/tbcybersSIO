const {
  parseAllowedOrigins,
  requestOrigin,
  isAllowedBrowserOrigin,
} = require('./corsAllowlist');
const { createCrossOriginCookieGuard } = require('../middleware/crossOriginCookieGuard');

describe('corsAllowlist', () => {
  it('parses ALLOWED_ORIGINS and drops a credentialed wildcard', () => {
    expect(parseAllowedOrigins('https://a.test, https://b.test')).toEqual([
      'https://a.test',
      'https://b.test',
    ]);
    expect(parseAllowedOrigins('*, https://a.test')).toEqual(['https://a.test']);
  });

  it('derives origin from Referer when Origin is absent', () => {
    const req = { headers: { referer: 'https://app.test/path?q=1' } };
    expect(requestOrigin(req)).toBe('https://app.test');
  });
});

describe('crossOriginCookieGuard', () => {
  const allowed = ['https://app.test'];
  const guard = createCrossOriginCookieGuard(allowed);
  const ACCESS = process.env.AUTH_ACCESS_COOKIE_NAME || 'cybersio_access_token';

  const run = (req) =>
    new Promise((resolve) => {
      const res = {
        statusCode: 200,
        status(code) {
          this.statusCode = code;
          return this;
        },
        json(body) {
          resolve({ status: this.statusCode, body });
        },
      };
      guard(req, res, () => resolve({ status: 200, body: null }));
    });

  it('blocks mutating requests with session cookie and no Origin/Referer', async () => {
    const req = {
      method: 'POST',
      headers: { cookie: `${ACCESS}=jwt-here` },
    };
    const out = await run(req);
    expect(out.status).toBe(403);
    expect(out.body.code).toBe('ORIGIN_NOT_ALLOWED');
  });

  it('allows mutating requests when Origin is allowlisted', async () => {
    const req = {
      method: 'POST',
      headers: {
        cookie: `${ACCESS}=jwt-here`,
        origin: 'https://app.test',
      },
    };
    const out = await run(req);
    expect(out.status).toBe(200);
  });

  it('allows Bearer-only mutating requests without Origin', async () => {
    const req = {
      method: 'POST',
      headers: { authorization: 'Bearer token-only' },
    };
    const out = await run(req);
    expect(out.status).toBe(200);
  });

  it('rejects disallowed Origin with session cookie', () => {
    expect(
      isAllowedBrowserOrigin('https://evil.test', allowed)
    ).toBe(false);
  });
});
