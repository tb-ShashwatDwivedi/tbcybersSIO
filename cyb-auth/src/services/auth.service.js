const userRepository = require('../repositories/user.repository');
const credentialRepository = require('../repositories/credential.repository');
const tenantService = require('./tenant.service');
const sessionService = require('./session.service');
const authorizationService = require('./authorization.service');
const auditService = require('./audit.service');
const { verifyPassword } = require('../lib/password');
const {
  buildAccessPayload,
  signAccessToken,
  signRefreshToken,
} = require('../lib/tokens');
const AppError = require('../lib/app-error');
const config = require('../config');

const ACCESS_SESSION_MS = 15 * 60 * 1000;
const REFRESH_TOKEN_MS = 7 * 24 * 60 * 60 * 1000;

async function login({ tenantSlug, email, password, ipAddress, userAgent }) {
  const tenant = await tenantService.getBySlug(tenantSlug || 'default');
  const user = await userRepository.findByEmail(tenant.id, email);

  if (!user || user.status !== 'active') {
    await auditService.log({
      tenantId: tenant.id,
      eventType: 'AUTHENTICATION_FAILURE',
      actorIp: ipAddress,
      actorUserAgent: userAgent,
      reason: 'invalid_credentials',
    });
    throw AppError.unauthorized('Invalid credentials');
  }

  if (user.locked_until && new Date(user.locked_until) > new Date()) {
    throw AppError.forbidden('Account is locked');
  }

  const passwordValid = await verifyPassword(password, user.password_hash);
  if (!passwordValid) {
    await credentialRepository.updateFailedAttempts(
      user.id,
      (user.failed_login_attempts || 0) + 1,
      null
    );
    throw AppError.unauthorized('Invalid credentials');
  }

  await credentialRepository.resetFailedAttempts(user.id);

  const expiresAt = new Date(Date.now() + ACCESS_SESSION_MS);
  const session = await sessionService.createSession({
    userId: user.id,
    tenantId: tenant.id,
    ipAddress,
    userAgent,
    expiresAt,
  });

  const accessToken = signAccessToken(buildAccessPayload({ user, session }));
  const refreshToken = signRefreshToken({
    sub: user.id,
    session_id: session.id,
    tenant_id: tenant.id,
  });

  await sessionService.createRefreshToken(
    session,
    refreshToken,
    new Date(Date.now() + REFRESH_TOKEN_MS)
  );

  await auditService.log({
    tenantId: tenant.id,
    eventType: 'AUTHENTICATION_SUCCESS',
    actorUserId: user.id,
    actorIp: ipAddress,
    actorUserAgent: userAgent,
  });

  return {
    accessToken,
    refreshToken,
    tokenType: 'Bearer',
    expiresIn: config.jwt.accessTtl,
    user: {
      id: user.id,
      tenantId: user.tenant_id,
      username: user.username,
      email: user.email,
    },
  };
}

async function logout(session) {
  await sessionService.revoke(session.id, 'logout');
  await auditService.log({
    tenantId: session.tenant_id,
    eventType: 'SESSION_REVOKED',
    actorUserId: session.user_id,
    reason: 'logout',
  });
}

async function me(userId, tenantId) {
  const user = await userRepository.findById(tenantId, userId);
  if (!user) throw AppError.notFound('User not found');

  const [roles, permissions] = await Promise.all([
    authorizationService.listEffectiveRoles(userId),
    authorizationService.listEffectivePermissions(userId, tenantId),
  ]);

  return { user, roles, permissions };
}

module.exports = { login, logout, me };
