const { query } = require('../database/query');
const Q = require('../queries/roles');

async function listByTenant(tenantId, { limit, offset }) {
  const { rows } = await query(Q.LIST_BY_TENANT, [tenantId, limit, offset]);
  return rows;
}

async function findById(tenantId, id) {
  const { rows } = await query(Q.FIND_BY_ID, [id, tenantId]);
  return rows[0] || null;
}

async function create(data) {
  const { rows } = await query(Q.CREATE, [
    data.tenantId,
    data.name,
    data.description || null,
    data.status || 'active',
    data.isSystem || false,
  ]);
  return rows[0];
}

async function update(tenantId, id, data) {
  const { rows } = await query(Q.UPDATE, [
    id,
    tenantId,
    data.name,
    data.description,
    data.status,
  ]);
  return rows[0] || null;
}

module.exports = { listByTenant, findById, create, update };
