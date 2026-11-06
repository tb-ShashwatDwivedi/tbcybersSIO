const catalogRepository = require('../repositories/catalog.repository');

async function listProducts() {
  return catalogRepository.listProducts();
}

async function listPermissions(pagination) {
  return catalogRepository.listPermissions(pagination);
}

module.exports = { listProducts, listPermissions };
