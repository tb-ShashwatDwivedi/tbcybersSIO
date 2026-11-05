const { query } = require('../database/query');
const Q = require('../queries/sessions');

async function create(data) {
  const { rows } = await query(Q.CREATE, [
    data.userId,
    data.tenantId,
    data.jwtId,
    data.authProviderType || 'local',
    data.ipAddress || null,
    data.userAgent || null,
    data.expiresAt,
  ]);
  return rows[0];
}

async function findByJti(jti) {
  const { rows } = await query(Q.FIND_BY_JTI, [jti]);
  return rows[0] || null;
}

async function revoke(sessionId, reason) {
  const { rows } = await query(Q.REVOKE, [sessionId, reason]);
  return rows[0];
}

module.exports = { create, findByJti, revoke };
