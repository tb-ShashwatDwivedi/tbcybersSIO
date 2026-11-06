const { query } = require('../database/query');
const Q = require('../queries/rolePermissions');

async function assign(roleId, permissionId, assignedBy) {
  const { rows } = await query(Q.ASSIGN, [roleId, permissionId, assignedBy]);
  return rows[0] || null;
}

async function listForRole(roleId) {
  const { rows } = await query(Q.LIST_FOR_ROLE, [roleId]);
  return rows;
}

module.exports = { assign, listForRole };
