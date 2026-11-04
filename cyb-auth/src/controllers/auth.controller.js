const asyncHandler = require('../lib/async-handler');
const { ok, noContent } = require('../lib/http-response');
const AppError = require('../lib/app-error');
const authService = require('../services/auth.service');

const login = asyncHandler(async (req, res) => {
  const data = await authService.login({
    tenantSlug: req.body.tenantSlug,
    email: req.body.email,
    password: req.body.password,
    ipAddress: req.ip,
    userAgent: req.get('user-agent'),
  });
  ok(res, data);
});

const logout = asyncHandler(async (req, res) => {
  await authService.logout(req.auth.session);
  noContent(res);
});

const me = asyncHandler(async (req, res) => {
  const data = await authService.me(req.auth.userId, req.auth.tenantId);
  ok(res, data);
});

const refresh = asyncHandler(async () => {
  throw AppError.notImplemented('Token refresh is not implemented yet');
});

module.exports = { login, logout, me, refresh };
