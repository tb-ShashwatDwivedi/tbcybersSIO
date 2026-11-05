const roleRepository = require('../repositories/role.repository');
const rolePermissionRepository = require('../repositories/rolePermission.repository');
const userRoleRepository = require('../repositories/userRole.repository');
const AppError = require('../lib/app-error');

async function list(tenantId, pagination) {
  return roleRepository.listByTenant(tenantId, pagination);
}

async function create(tenantId, data) {
  return roleRepository.create({
    tenantId,
    name: data.name,
    description: data.description,
    status: data.status,
    isSystem: data.isSystem,
  });
}

async function update(tenantId, id, data) {
  const role = await roleRepository.update(tenantId, id, data);
  if (!role) throw AppError.notFound('Role not found');
  return role;
}

async function assignPermissions(tenantId, roleId, permissionIds, assignedBy) {
  const role = await roleRepository.findById(tenantId, roleId);
  if (!role) throw AppError.notFound('Role not found');

  const assigned = [];
  for (const permissionId of permissionIds) {
    const row = await rolePermissionRepository.assign(roleId, permissionId, assignedBy);
    if (row) assigned.push(row);
  }
  return assigned;
}

async function assignToUser(tenantId, userId, roleId, assignedBy) {
  const role = await roleRepository.findById(tenantId, roleId);
  if (!role) throw AppError.notFound('Role not found');
  return userRoleRepository.assign(userId, roleId, assignedBy);
}

module.exports = {
  list,
  create,
  update,
  assignPermissions,
  assignToUser,
};
