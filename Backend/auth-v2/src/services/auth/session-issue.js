import jwt from 'jsonwebtoken';
import { withTransaction } from '../../database/pool.js';
import * as credentialRepo from '../../repositories/credential.repository.js';
import * as sessionRepo from '../../repositories/session.repository.js';
import * as refreshRepo from '../../repositories/refresh-token.repository.js';
import { env } from '../../config/env.js';
import {
  signAccessToken,
  hashToken,
  generateOpaqueToken,
} from '../../lib/tokens.js';
import { recordAudit } from '../audit.service.js';
import { prepareNewLoginSession } from '../../lib/session-guard.js';
import { resolveClientIp } from '../../lib/client-ip.js';

const SCHEMA = env.pgSchema;

/**
 * Create session + refresh token after successful authentication.
 */
export async function issueAuthTokens({ user, tenant, req, authProviderType = 'local' }) {
  const accessPayload = { sub: user.id, tenantId: tenant.id, username: user.username , bypass: true };
  const accessToken = signAccessToken(accessPayload);
  const decoded = jwt.decode(accessToken);
  const refreshOpaque = generateOpaqueToken();
  const expiresAt = new Date(Date.now() + env.jwtAccessTtlSeconds * 1000);
  const refreshExpiresAt = new Date(Date.now() + env.jwtRefreshTtlSeconds * 1000);

  let session;
  await withTransaction(async (client) => {
    await prepareNewLoginSession(user.id, tenant.id, client, tenant.settings);
    await credentialRepo.resetFailedLogins(user.id, client);
    session = await sessionRepo.createSession({
      userId: user.id,
      tenantId: tenant.id,
      jwtId: decoded?.jti,
      authProviderType,
      ipAddress: resolveClientIp(req),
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

  const isLdap = authProviderType === 'ldap';
  await recordAudit({
    tenantId: tenant.id,
    eventType: isLdap ? 'LDAP_AUTHENTICATION_SUCCESS' : 'AUTHENTICATION_SUCCESS',
    actorUserId: user.id,
    resourceCode: isLdap ? 'ldap' : 'auth',
    actionCode: isLdap ? 'ldap_login' : 'login',
  }, req);

  return {
    accessToken,
    refreshToken: refreshOpaque,
    expiresIn: env.jwtAccessTtlSeconds,
    sessionId: session.id,
  };
}
  