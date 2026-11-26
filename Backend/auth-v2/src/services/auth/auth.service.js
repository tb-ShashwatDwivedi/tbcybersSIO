import * as tenantRepo from '../../repositories/tenant.repository.js';
import * as userRepo from '../../repositories/user.repository.js';
import * as credentialRepo from '../../repositories/credential.repository.js';
import * as sessionRepo from '../../repositories/session.repository.js';
import * as refreshRepo from '../../repositories/refresh-token.repository.js';
import { verifyPassword } from '../../lib/password.js';
import {
  getPasswordPolicyFromTenantSettings,
  isPasswordExpired,
} from '../../lib/password-policy.js';
import { env } from '../../config/env.js';
import jwt from 'jsonwebtoken';
import {
  signAccessToken,
  hashToken,
  generateOpaqueToken,
} from '../../lib/tokens.js';
import { withTransaction } from '../../database/pool.js';
import { PasswordExpiredError, UnauthorizedError, ValidationError } from '../../lib/app-error.js';
import { parseEmailForAuth } from '../../lib/email.js';
import { openTransportBody } from '../../lib/password-transport.js';
import { recordAudit } from '../audit.service.js';
import { recordAuthFailureAudit } from '../../lib/auth-failure-audit.js';
import { getEffectivePermissionsForUser, userHasSuperAdminRole } from '../permission.service.js';
import * as userRepoRoles from '../../repositories/user.repository.js';
import { issueAuthTokens } from './session-issue.js';
import { assertSessionNotIdle } from '../../lib/session-guard.js';
import { assertTenantPlatformLicenseForLogin } from '../license/license-enforcement.service.js';
import * as tbpamFacade from '../integrations/tbpam/tbpam.facade.js';

export async function login(body, req) {
  openTransportBody(body, ['email', 'username', 'password']);
  const { email, password, tenantSlug, username } = body ?? {};

  if (tenantSlug != null && String(tenantSlug).trim() !== '') {
    throw new ValidationError('tenantSlug is not used for login; use email and password');
  }
  if (username != null && String(username).trim() !== '') {
    throw new ValidationError('username is not used for login; use email and password');
  }
  if (!email || !password) {
    throw new ValidationError('email and password are required');
  }

  const normalizedEmail = parseEmailForAuth(email);
  if (!normalizedEmail) {
    throw new ValidationError('email is invalid');
  }

  const user = await userRepo.findByEmail(normalizedEmail);
  if (!user || user.status !== 'active') {
    await recordAuthFailureAudit(req, {
      actionCode: 'login',
      reason: 'User not found or inactive',
      normalizedEmail,
      user: user ?? undefined,
    });
    throw new UnauthorizedError('Invalid credentials');
  }

  const tenant = await tenantRepo.findById(user.tenant_id);
  if (!tenant || tenant.status !== 'active') {
    await recordAuthFailureAudit(req, {
      actionCode: 'login',
      reason: 'Tenant missing or inactive',
      normalizedEmail,
      user,
      tenantId: tenant?.id ?? user.tenant_id,
    });
    throw new UnauthorizedError('Invalid credentials');
  }

  await assertTenantPlatformLicenseForLogin(tenant.id, user.id);

  const credential = await credentialRepo.findByUserId(user.id);
  if (!credential) {
    await recordAuthFailureAudit(req, {
      actionCode: 'login',
      reason: 'Invalid credentials',
      normalizedEmail,
      user,
      tenantId: tenant.id,
    });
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

  if (user.identity_source === 'local') {
    // Intent: tenant password rotation applies to local users only, not platform SUPER_ADMIN.
    const rotationPolicy = getPasswordPolicyFromTenantSettings(tenant.settings).rotation;
    const superAdmin = await userHasSuperAdminRole(user.id, tenant.id);
    if (!superAdmin && isPasswordExpired(credential, rotationPolicy)) {
      await recordAudit({
        tenantId: tenant.id,
        eventType: 'LOGIN_DENIED_PASSWORD_EXPIRED',
        actorUserId: user.id,
        resourceCode: 'auth',
        actionCode: 'login',
      }, req);
      throw new PasswordExpiredError(
        'Your password has expired. Use forgot password to set a new one.'
      );
    }
  }

  const tokens = await issueAuthTokens({ user, tenant, req, authProviderType: 'local' });
  const guacTotp = body?.guacTotp ?? body?.['guac-totp'];
  const pam = await tbpamFacade.enrichLoginSession({
    tenant,
    user,
    password,
    guacTotp,
    req,
  });
  return { ...tokens, ...pam };
}

export async function refresh(refreshToken, req) {
  if (!refreshToken) throw new ValidationError('refreshToken is required');

  const stored = await refreshRepo.findByTokenHash(hashToken(refreshToken));
  if (!stored || stored.is_used || new Date(stored.expires_at) < new Date()) {
    console.log('refresh token failed : stored not found', stored);
    throw new UnauthorizedError('Invalid refresh token');
  }

  const user = await userRepo.findById(stored.tenant_id, stored.user_id);
  if (!user) {
    console.log('refresh token failed : user not found', user);
    throw new UnauthorizedError('Invalid refresh token');
  }

  const session = await sessionRepo.findSessionById(stored.session_id);
  if (!session || session.status !== 'active') {
    console.log('refresh token failed : session not active', session.status);
    throw new UnauthorizedError('Invalid refresh token');
  }
  // if (new Date(session.expires_at) < new Date()) {
  //   console.log('refresh token failed : session expired', session.expires_at);
  //   throw new UnauthorizedError('Invalid refresh token');
  // }

  const tenant = await tenantRepo.findById(stored.tenant_id);
  await assertSessionNotIdle(session, tenant?.settings);

  const accessToken = signAccessToken({ sub: user.id, tenantId: user.tenant_id, username: user.username, bypass: true });
  const decoded = jwt.decode(accessToken);
  const newRefresh = generateOpaqueToken();
  const refreshExpiresAt = new Date(Date.now() + env.jwtRefreshTtlSeconds * 1000);
  const accessExpiresAt = new Date(Date.now() + env.jwtAccessTtlSeconds * 1000);

  await withTransaction(async (client) => {
    const newRow = await refreshRepo.createRefreshToken({
      sessionId: stored.session_id,
      userId: stored.user_id,
      tenantId: stored.tenant_id,
      tokenHash: hashToken(newRefresh),
      expiresAt: refreshExpiresAt,
    }, client);

    await refreshRepo.markUsed(stored.id, newRow.id, client);

    const updated = await sessionRepo.updateSessionJwt(stored.session_id, {
      jwtId: decoded?.jti,
      expiresAt: accessExpiresAt,
    }, client);
    if (!updated) {
      throw new UnauthorizedError('Invalid refresh token');
    }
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
  const tenant = await tenantRepo.findById(tenantId);
  const roles = await userRepoRoles.getEffectiveUserRoles(tenantId, userId);
  const groups = await userRepoRoles.getUserGroups(tenantId, userId);
  const profiles = await userRepoRoles.getUserProfiles(tenantId, userId);
  const effectivePermissions = await getEffectivePermissionsForUser(userId, tenantId);

  return {
    ...user,
    tenant_id: tenantId,
    tenant_name: tenant?.name ?? null,
    tenant_slug: tenant?.slug ?? null,
    roles,
    groups,
    profiles,
    effectivePermissions,
  };
}
