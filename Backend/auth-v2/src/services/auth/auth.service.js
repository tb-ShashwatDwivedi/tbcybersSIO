import { withTransaction } from '../../database/pool.js';
import * as tenantRepo from '../../repositories/tenant.repository.js';
import * as userRepo from '../../repositories/user.repository.js';
import * as credentialRepo from '../../repositories/credential.repository.js';
import * as sessionRepo from '../../repositories/session.repository.js';
import * as refreshRepo from '../../repositories/refresh-token.repository.js';
import { verifyPassword } from '../../lib/password.js';
import { env } from '../../config/env.js';

const SCHEMA = env.pgSchema;
import jwt from 'jsonwebtoken';
import {
  signAccessToken,
  hashToken,
  generateOpaqueToken,
} from '../../lib/tokens.js';
import { UnauthorizedError, ValidationError } from '../../lib/app-error.js';
import { recordAudit } from '../audit.service.js';
import { getEffectivePermissionsForUser } from '../permission.service.js';
import * as userRepoRoles from '../../repositories/user.repository.js';

export async function login({ tenantSlug, username, password }, req) {
  if (!tenantSlug || !username || !password) {
    throw new ValidationError('tenantSlug, username and password are required');
  }

  const tenant = await tenantRepo.findBySlug(tenantSlug);
  if (!tenant || tenant.status !== 'active') {
    await recordAudit({
      tenantId: tenant?.id,
      eventType: 'AUTHENTICATION_FAILURE',
      reason: 'Invalid tenant',
      resourceCode: 'auth',
      actionCode: 'login',
    }, req);
    throw new UnauthorizedError('Invalid credentials');
  }

  const user = await userRepo.findByUsername(tenant.id, username);
  if (!user || user.status !== 'active') {
    await recordAudit({
      tenantId: tenant.id,
      eventType: 'AUTHENTICATION_FAILURE',
      reason: 'User not found or inactive',
      resourceCode: 'auth',
      actionCode: 'login',
    }, req);
    throw new UnauthorizedError('Invalid credentials');
  }

  const credential = await credentialRepo.findByUserId(user.id);
  if (!credential) {
    throw new UnauthorizedError('Invalid credentials');
  }

  if (credential.locked_until && new Date(credential.locked_until) > new Date()) {
    throw new UnauthorizedError('Account temporarily locked');
  }

  const valid = await verifyPassword(credential.password_hash, password);
  if (!valid) {
    await credentialRepo.recordFailedLogin(user.id);
    await recordAudit({
      tenantId: tenant.id,
      eventType: 'AUTHENTICATION_FAILURE',
      actorUserId: user.id,
      reason: 'Invalid password',
      resourceCode: 'auth',
      actionCode: 'login',
    }, req);
    throw new UnauthorizedError('Invalid credentials');
  }

  const accessPayload = { sub: user.id, tenantId: tenant.id, username: user.username };
  const accessToken = signAccessToken(accessPayload);
  const decoded = jwt.decode(accessToken);
  const refreshOpaque = generateOpaqueToken();
  const expiresAt = new Date(Date.now() + env.jwtAccessTtlSeconds * 1000);
  const refreshExpiresAt = new Date(Date.now() + env.jwtRefreshTtlSeconds * 1000);

  let session;
  await withTransaction(async (client) => {
    await credentialRepo.resetFailedLogins(user.id, client);
    session = await sessionRepo.createSession({
      userId: user.id,
      tenantId: tenant.id,
      jwtId: decoded?.jti,
      authProviderType: 'local',
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      expiresAt,
    }, client);

    await refreshRepo.createRefreshToken({
      sessionId: session.id,
      userId: user.id,
      tenantId: tenant.id,
      tokenHash: hashToken(refreshOpaque),
      expiresAt: refreshExpiresAt,
    }, client);

    await client.query(
      `UPDATE ${SCHEMA}.users SET last_login_at = now(), updated_at = now() WHERE id = $1`,
      [user.id]
    );
  });

  await recordAudit({
    tenantId: tenant.id,
    eventType: 'AUTHENTICATION_SUCCESS',
    actorUserId: user.id,
    resourceCode: 'auth',
    actionCode: 'login',
  }, req);

  return {
    accessToken,
    refreshToken: refreshOpaque,
    expiresIn: env.jwtAccessTtlSeconds,
    sessionId: session.id,
  };
}

export async function refresh(refreshToken, req) {
  if (!refreshToken) throw new ValidationError('refreshToken is required');

  const stored = await refreshRepo.findByTokenHash(hashToken(refreshToken));
  if (!stored || stored.is_used || new Date(stored.expires_at) < new Date()) {
    throw new UnauthorizedError('Invalid refresh token');
  }

  const user = await userRepo.findById(stored.tenant_id, stored.user_id);
  if (!user) throw new UnauthorizedError('Invalid refresh token');

  const accessToken = signAccessToken({ sub: user.id, tenantId: user.tenant_id, username: user.username });
  const decoded = JSON.parse(Buffer.from(accessToken.split('.')[1], 'base64').toString());
  const newRefresh = generateOpaqueToken();
  const refreshExpiresAt = new Date(Date.now() + env.jwtRefreshTtlSeconds * 1000);

  await withTransaction(async (client) => {
    const newRow = await refreshRepo.createRefreshToken({
      sessionId: stored.session_id,
      userId: stored.user_id,
      tenantId: stored.tenant_id,
      tokenHash: hashToken(newRefresh),
      expiresAt: refreshExpiresAt,
    }, client);

    await refreshRepo.markUsed(stored.id, newRow.id, client);

    await sessionRepo.createSession({
      userId: user.id,
      tenantId: user.tenant_id,
      jwtId: decoded?.jti,
      authProviderType: 'local',
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      expiresAt: new Date(Date.now() + env.jwtAccessTtlSeconds * 1000),
    }, client);
  });

  await recordAudit({
    tenantId: user.tenant_id,
    eventType: 'TOKEN_REFRESHED',
    actorUserId: user.id,
    resourceCode: 'auth',
    actionCode: 'refresh',
  }, req);

  return { accessToken, refreshToken: newRefresh, expiresIn: env.jwtAccessTtlSeconds };
}

export async function logout(req) {
  if (req.user?.sessionId) {
    await sessionRepo.revokeSession(req.user.sessionId, 'logout');
    await recordAudit({
      tenantId: req.tenantId,
      eventType: 'SESSION_REVOKED',
      actorUserId: req.user.id,
      resourceCode: 'auth',
      actionCode: 'logout',
    }, req);
  }
}

export async function getMe(userId, tenantId) {
  const user = await userRepo.findById(tenantId, userId);
  const roles = await userRepoRoles.getUserRoles(tenantId, userId);
  const groups = await userRepoRoles.getUserGroups(tenantId, userId);
  const profiles = await userRepoRoles.getUserProfiles(tenantId, userId);
  const effectivePermissions = await getEffectivePermissionsForUser(userId, tenantId);

  return {
    ...user,
    roles,
    groups,
    profiles,
    effectivePermissions,
  };
}
