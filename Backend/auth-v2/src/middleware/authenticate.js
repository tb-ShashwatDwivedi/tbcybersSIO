import { query } from '../database/pool.js';
import { env } from '../config/env.js';
import { verifyAccessToken } from '../lib/tokens.js';
import { getAccessTokenFromRequest } from '../lib/auth-cookies.js';
import { UnauthorizedError } from '../lib/app-error.js';

const SCHEMA = env.pgSchema;

export async function authenticate(req, _res, next) {
  try {
    const token = getAccessTokenFromRequest(req);
    if (!token) {
      throw new UnauthorizedError('Missing access token');
    }

    const payload = verifyAccessToken(token);

    const sessionRes = await query(
      `SELECT s.id, s.user_id, s.tenant_id, s.status, s.mfa_verified, s.expires_at,
              u.username, u.email, u.display_name, u.status AS user_status
       FROM ${SCHEMA}.user_sessions s
       INNER JOIN ${SCHEMA}.users u ON u.id = s.user_id
       WHERE s.jwt_id = $1
       LIMIT 1`,
      [payload.jti]
    );

    const session = sessionRes.rows[0];
    if (!session || session.status !== 'active') {
      throw new UnauthorizedError('Session is not active');
    }

    if (new Date(session.expires_at) < new Date()) {
      throw new UnauthorizedError('Session expired');
    }

    if (session.user_status !== 'active') {
      throw new UnauthorizedError('User is not active');
    }

    req.user = {
      id: session.user_id,
      tenantId: session.tenant_id,
      username: session.username,
      email: session.email,
      displayName: session.display_name,
      sessionId: session.id,
      mfaVerified: session.mfa_verified,
    };

    req.tenantId = session.tenant_id;
    next();
  } catch (err) {
    next(err);
  }
}
