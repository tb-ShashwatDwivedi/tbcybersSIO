const { query } = require('../database/query');
const Q = require('../queries/users');

async function findById(tenantId, id) {
  const { rows } = await query(Q.FIND_BY_ID, [id, tenantId]);
  return rows[0] || null;
}

async function findByEmail(tenantId, email) {
  const { rows } = await query(Q.FIND_BY_EMAIL, [tenantId, email]);
  return rows[0] || null;
}

async function listByTenant(tenantId, { limit, offset }) {
  const { rows } = await query(Q.LIST_BY_TENANT, [tenantId, limit, offset]);
  return rows;
}

async function countByTenant(tenantId) {
  const { rows } = await query(Q.COUNT_BY_TENANT, [tenantId]);
  return rows[0].total;
}

async function create(data) {
  const { rows } = await query(Q.CREATE, [
    data.tenantId,
    data.username,
    data.email,
    data.displayName || null,
    data.status || 'active',
    data.identitySource || 'local',
  ]);
  return rows[0];
}

module.exports = {
  findById,
  findByEmail,
  listByTenant,
  countByTenant,
  create,
};
