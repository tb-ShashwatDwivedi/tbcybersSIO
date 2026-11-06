const { query } = require('../database/query');
const Q = require('../queries/userRoles');

async function assign(userId, roleId, assignedBy, expiresAt = null) {
  const { rows } = await query(Q.ASSIGN, [userId, roleId, assignedBy, expiresAt]);
  return rows[0] || null;
}

async function listForUser(userId) {
  const { rows } = await query(Q.LIST_FOR_USER, [userId]);
  return rows;
}

module.exports = { assign, listForUser };
