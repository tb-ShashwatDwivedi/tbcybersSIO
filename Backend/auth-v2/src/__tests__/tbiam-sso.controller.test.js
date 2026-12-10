import { jest } from '@jest/globals';

const tbiamSsoLogin = jest.fn();

jest.unstable_mockModule('../services/auth/tbiam-sso.service.js', () => ({
  tbiamSsoLogin,
}));
jest.unstable_mockModule('../lib/permission-catalog-service-key.js', () => ({
  readServiceKeyFromRequest: (req) => {
    const raw = req.headers?.['x-auth-v2-service-key'];
    return typeof raw === 'string' ? raw.trim() : '';
  },
  isValidPermissionCatalogServiceKey: (key) => key === 'good-key',
}));

const { tbiamSso } = await import('../controllers/tbiam-sso.controller.js');
const { UnauthorizedError } = await import('../lib/app-error.js');

function mockRes() {
  return {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test('missing service key is 401', async () => {
  const err = await tbiamSso({ headers: {}, body: {} }, mockRes()).catch((e) => e);
  expect(err).toBeInstanceOf(UnauthorizedError);
  expect(err.statusCode).toBe(401);
  expect(tbiamSsoLogin).not.toHaveBeenCalled();
});

test('valid service key returns tokens', async () => {
  tbiamSsoLogin.mockResolvedValue({ accessToken: 'access', refreshToken: 'refresh' });
  const res = mockRes();
  await tbiamSso(
    { headers: { 'x-auth-v2-service-key': 'good-key' }, body: { realm: 'guacamole' } },
    res
  );
  expect(res.body.data.accessToken).toBe('access');
});
