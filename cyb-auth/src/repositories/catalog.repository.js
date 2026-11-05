const { query } = require('../database/query');
const Q = require('../queries/catalog');

async function listProducts() {
  const { rows } = await query(Q.LIST_PRODUCTS);
  return rows;
}

async function listPermissions({ limit, offset }) {
  const { rows } = await query(Q.LIST_PERMISSIONS, [limit, offset]);
  return rows;
}

async function findPermissionByKey(permissionKey) {
  const { rows } = await query(Q.FIND_PERMISSION_BY_KEY, [permissionKey]);
  return rows[0] || null;
}

module.exports = { listProducts, listPermissions, findPermissionByKey };
