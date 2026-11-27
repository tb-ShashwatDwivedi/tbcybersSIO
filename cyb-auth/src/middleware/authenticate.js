const AppError = require('../lib/app-error');
const { verifyAccessToken } = require('../lib/tokens');
const sessionService = require('../services/session.service');
const userRepository = require('../repositories/user.repository');
const asyncHandler = require('../lib/async-handler');

const authenticate = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    throw AppError.unauthorized('Bearer token required');
  }


  const token = header.slice(7);
  const payload = verifyAccessToken(token);
  const session = await sessionService.findActiveByJti(payload.jti);

  if (!session || session.user_id !== payload.sub) {
    throw AppError.unauthorized('Session is invalid or expired');
  }

  const user = await userRepository.findById(payload.tenant_id, payload.sub);
  if (!user) {
    throw AppError.unauthorized('User not found');
  }

  req.auth = {
    userId: user.id,
    tenantId: user.tenant_id,
    sessionId: session.id,
    jti: session.jwt_id,
    user,
    session,
  };

  next();
});

module.exports = authenticate;
