const userRepository = require('../repositories/user.repository');
const credentialRepository = require('../repositories/credential.repository');
const { hashPassword } = require('../lib/password');
const { buildPaginationMeta } = require('../lib/pagination');
const AppError = require('../lib/app-error');

async function list(tenantId, pagination) {
  const [rows, total] = await Promise.all([
    userRepository.listByTenant(tenantId, pagination),
    userRepository.countByTenant(tenantId),
  ]);

  return {
    users: rows,
    pagination: buildPaginationMeta({
      ...pagination,
      total,
      count: rows.length,
    }),
  };
}

async function getById(tenantId, id) {
  const user = await userRepository.findById(tenantId, id);
  if (!user) throw AppError.notFound('User not found');
  return user;
}

async function create(tenantId, data) {
  const user = await userRepository.create({
    tenantId,
    username: data.username,
    email: data.email,
    displayName: data.displayName,
    status: data.status,
  });

  const passwordHash = await hashPassword(data.password);
  await credentialRepository.create(user.id, passwordHash);
  return user;
}

module.exports = { list, getById, create };
