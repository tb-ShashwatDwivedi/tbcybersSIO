const crypto = require('crypto');
const { newSessionId } = require('../lib/tokens');
const sessionRepository = require('../repositories/session.repository');
const refreshTokenRepository = require('../repositories/refreshToken.repository');

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

async function createSession(data) {
  const jwtId = newSessionId();
  return sessionRepository.create({ ...data, jwtId });
}

async function createRefreshToken(session, rawToken, expiresAt) {
  return refreshTokenRepository.create({
    sessionId: session.id,
    userId: session.user_id,
    tenantId: session.tenant_id,
    tokenHash: hashToken(rawToken),
    expiresAt,
  });
}

async function findActiveByJti(jti) {
  return sessionRepository.findByJti(jti);
}

async function revoke(sessionId, reason = 'logout') {
  return sessionRepository.revoke(sessionId, reason);
}

module.exports = {
  createSession,
  createRefreshToken,
  findActiveByJti,
  revoke,
  hashToken,
};
