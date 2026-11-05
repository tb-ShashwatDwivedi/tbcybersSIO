const tenantRepository = require('../repositories/tenant.repository');
const AppError = require('../lib/app-error');

async function getById(id) {
  const tenant = await tenantRepository.findById(id);
  if (!tenant) throw AppError.notFound('Tenant not found');
  return tenant;
}

async function getBySlug(slug) {
  const tenant = await tenantRepository.findBySlug(slug);
  if (!tenant) throw AppError.notFound('Tenant not found');
  return tenant;
}

module.exports = { getById, getBySlug };
