const { query } = require('../database/query');
const Q = require('../queries/credentials');

async function create(userId, passwordHash) {
  const { rows } = await query(Q.CREATE, [userId, passwordHash]);
  return rows[0];
}

async function updateFailedAttempts(userId, failedAttempts, lockedUntil) {
  const { rows } = await query(Q.UPDATE_FAILED_ATTEMPTS, [
    userId,
    failedAttempts,
    lockedUntil,
  ]);
  return rows[0];
}

async function resetFailedAttempts(userId) {
  await query(Q.RESET_FAILED_ATTEMPTS, [userId]);
}

module.exports = { create, updateFailedAttempts, resetFailedAttempts };
