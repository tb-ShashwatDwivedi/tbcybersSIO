const { query } = require('../database/query');
const Q = require('../queries/refreshTokens');

async function create(data) {
  const { rows } = await query(Q.CREATE, [
    data.sessionId,
    data.userId,
    data.tenantId,
    data.tokenHash,
    data.expiresAt,
  ]);
  return rows[0];
}

async function findByHash(tokenHash) {
  const { rows } = await query(Q.FIND_BY_HASH, [tokenHash]);
  return rows[0] || null;
}

async function markUsed(id, replacedBy) {
  await query(Q.MARK_USED, [id, replacedBy]);
}

module.exports = { create, findByHash, markUsed };
