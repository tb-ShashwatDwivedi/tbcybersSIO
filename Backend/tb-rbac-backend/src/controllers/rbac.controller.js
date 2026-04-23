const httpStatus = require('http-status');
const authorizationService = require('../services/AuthorizationService');
const ApiResponse = require('../utils/ApiResponse');
const catchAsync = require('../utils/catchAsync');
const logger = require('../utils/logger');

// Role Management
const addRole = catchAsync(async (req, res) => {
  const { role, inheritedRole, product, status = 'active', description } = req.body;
  
  // Convert product to array if it's a string
  let productArray = product;
  if (typeof product === 'string') {
    productArray = [product];
  } else if (Array.isArray(product)) {
    productArray = product;
  } else if (product === null || product === undefined) {
    productArray = null;
  }
  
  logger.info(`Adding role: ${role}${inheritedRole ? ` (inherits from ${inheritedRole})` : ''}${productArray ? ` (products: ${JSON.stringify(productArray)})` : ''} (status: ${status})`);

  const result = await authorizationService.addRole(role, inheritedRole, productArray, status, description);

  if (result.success) {
    res.status(httpStatus.CREATED).json(
      new ApiResponse(httpStatus.CREATED, { role, inheritedRole, product: productArray, status, description }, 'Role added successfully')
    );
  } else {
    const statusCode = result.code === 'ROLE_EXISTS' ? httpStatus.CONFLICT : httpStatus.BAD_REQUEST;
    res.status(statusCode).json(
      new ApiResponse(statusCode, null, result.error, false)
    );
  }
});

const removeRole = catchAsync(async (req, res) => {
  const { role } = req.params;
  
  logger.info(`Removing role: ${role}`);

  const success = await authorizationService.removeRole(role);

  if (success) {
    res.status(httpStatus.OK).json(
      new ApiResponse(httpStatus.OK, { role }, 'Role removed successfully')
    );
  } else {
    res.status(httpStatus.BAD_REQUEST).json(
      new ApiResponse(httpStatus.BAD_REQUEST, null, 'Failed to remove role', false)
    );
  }
});

const getAllRoles = catchAsync(async (req, res) => {
  const { product, status } = req.query;
  const filters = {};
  
  if (product) {
    // Handle both comma-separated string and array
    if (typeof product === 'string') {
      filters.product = product.includes(',') ? product.split(',').map(p => p.trim()) : [product];
    } else if (Array.isArray(product)) {
      filters.product = product;
    }
  }
  if (status) filters.status = status;
  
  const roles = await authorizationService.getAllRoles(filters);
  
  res.status(httpStatus.OK).json(
    new ApiResponse(httpStatus.OK, { roles, count: roles.length, filters }, 'Roles retrieved successfully')
  );
});
const dropdownRoles = catchAsync(async (req, res) => {
  const { product, status } = req.query;
  const filters = {};
  
  if (product) {
    // Handle both comma-separated string and array
    if (typeof product === 'string') {
      filters.product = product.includes(',') ? product.split(',').map(p => p.trim()) : [product];
    } else if (Array.isArray(product)) {
      filters.product = product;
    }
  }
  if (status) filters.status = status;
  
  const roles = await authorizationService.dropdownRoles(filters);
  
  res.status(httpStatus.OK).json(
    new ApiResponse(httpStatus.OK, { roles, count: roles.length, filters }, 'Roles retrieved successfully')
  );
});

const getRole = catchAsync(async (req, res) => {
  const { role } = req.params;
  
  const roleData = await authorizationService.getRole(role);
  
  if (roleData) {
    res.status(httpStatus.OK).json(
      new ApiResponse(httpStatus.OK, { role: roleData }, 'Role retrieved successfully')
    );
  } else {
    res.status(httpStatus.NOT_FOUND).json(
      new ApiResponse(httpStatus.NOT_FOUND, null, 'Role not found', false)
    );
  }
});

const updateRole = catchAsync(async (req, res) => {
  const { role } = req.params;
  const { product, status, description, inheritedRole } = req.body;
  
  // Convert product to array if it's a string
  let productArray = product;
  if (typeof product === 'string') {
    productArray = [product];
  } else if (Array.isArray(product)) {
    productArray = product;
  } else if (product === null || product === undefined) {
    productArray = product; // Keep as is for null/undefined
  }
  
  logger.info(`Updating role: ${role} with products: ${JSON.stringify(productArray)}, status: ${status}, inheritedRole: ${inheritedRole}`);
  
  const updates = {};
  if (product !== undefined) updates.product = productArray;
  if (status !== undefined) updates.status = status;
  if (description !== undefined) updates.description = description;
  if (inheritedRole !== undefined) updates.inheritedRole = inheritedRole;
  
  const success = await authorizationService.updateRole(role, updates);
  
  if (success) {
    res.status(httpStatus.OK).json(
      new ApiResponse(httpStatus.OK, { role, updates }, 'Role updated successfully')
    );
  } else {
    res.status(httpStatus.BAD_REQUEST).json(
      new ApiResponse(httpStatus.BAD_REQUEST, null, 'Failed to update role', false)
    );
  }
});

const activateRole = catchAsync(async (req, res) => {
  const { role } = req.params;
  
  logger.info(`Activating role: ${role}`);
  
  const success = await authorizationService.activateRole(role);
  
  if (success) {
    res.status(httpStatus.OK).json(
      new ApiResponse(httpStatus.OK, { role, status: 'active' }, 'Role activated successfully')
    );
  } else {
    res.status(httpStatus.BAD_REQUEST).json(
      new ApiResponse(httpStatus.BAD_REQUEST, null, 'Failed to activate role', false)
    );
  }
});

const deactivateRole = catchAsync(async (req, res) => {
  const { role } = req.params;
  
  logger.info(`Deactivating role: ${role}`);
  
  const success = await authorizationService.deactivateRole(role);
  
  if (success) {
    res.status(httpStatus.OK).json(
      new ApiResponse(httpStatus.OK, { role, status: 'inactive' }, 'Role deactivated successfully')
    );
  } else {
    res.status(httpStatus.BAD_REQUEST).json(
      new ApiResponse(httpStatus.BAD_REQUEST, null, 'Failed to deactivate role', false)
    );
  }
});

// User Role Assignment
const assignUserRole = catchAsync(async (req, res) => {
  const { userId } = req.params;
  const { role } = req.body;
  
  logger.info(`Assigning role ${role} to user ${userId}`);

  const success = await authorizationService.assignUserRole(userId, role);

  if (success) {
    res.status(httpStatus.OK).json(
      new ApiResponse(httpStatus.OK, { userId, role }, 'Role assigned to user successfully')
    );
  } else {
    res.status(httpStatus.BAD_REQUEST).json(
      new ApiResponse(httpStatus.BAD_REQUEST, null, 'Failed to assign role to user', false)
    );
  }
});

const removeUserRole = catchAsync(async (req, res) => {
  const { userId, role } = req.params;
  
  logger.info(`Removing role ${role} from user ${userId}`);

  const success = await authorizationService.removeUserRole(userId, role);

  if (success) {
    res.status(httpStatus.OK).json(
      new ApiResponse(httpStatus.OK, { userId, role }, 'Role removed from user successfully')
    );
  } else {
    res.status(httpStatus.BAD_REQUEST).json(
      new ApiResponse(httpStatus.BAD_REQUEST, null, 'Failed to remove role from user', false)
    );
  }
});

const getUserRoles = catchAsync(async (req, res) => {
  const { userId } = req.params;
  
  const roles = await authorizationService.getUserRoles(userId);
  
  res.status(httpStatus.OK).json(
    new ApiResponse(httpStatus.OK, { userId, roles, count: roles.length }, 'User roles retrieved successfully')
  );
});

// Permission Management
const addPermission = catchAsync(async (req, res) => {
  const { subject, object, action, effect = 'allow' } = req.body;
  
  logger.info(`Adding permission: ${subject} -> ${object} -> ${action} (${effect})`);

  const success = await authorizationService.addPermission(subject, object, action, effect);

  if (success) {
    res.status(httpStatus.CREATED).json(
      new ApiResponse(httpStatus.CREATED, { subject, object, action, effect }, 'Permission added successfully')
    );
  } else {
    res.status(httpStatus.BAD_REQUEST).json(
      new ApiResponse(httpStatus.BAD_REQUEST, null, 'Failed to add permission', false)
    );
  }
});

const removePermission = catchAsync(async (req, res) => {
  const { subject, object, action } = req.body;
  
  logger.info(`Removing permission: ${subject} -> ${object} -> ${action}`);

  const success = await authorizationService.removePermission(subject, object, action);

  if (success) {
    res.status(httpStatus.OK).json(
      new ApiResponse(httpStatus.OK, { subject, object, action }, 'Permission removed successfully')
    );
  } else {
    res.status(httpStatus.BAD_REQUEST).json(
      new ApiResponse(httpStatus.BAD_REQUEST, null, 'Failed to remove permission', false)
    );
  }
});

const getRolePermissions = catchAsync(async (req, res) => {
  const { role } = req.params;
  
  const permissions = await authorizationService.getPermissionsForRole(role);
  
  res.status(httpStatus.OK).json(
    new ApiResponse(httpStatus.OK, { role, permissions, count: permissions.length }, 'Role permissions retrieved successfully')
  );
});

const getAllPolicies = catchAsync(async (req, res) => {
  const policies = await authorizationService.getAllPolicies();
  
  res.status(httpStatus.OK).json(
    new ApiResponse(httpStatus.OK, policies, 'All policies retrieved successfully')
  );
});

module.exports = {
  addRole,
  removeRole,
  getAllRoles,
  dropdownRoles,
  getRole,
  updateRole,
  activateRole,
  deactivateRole,
  assignUserRole,
  removeUserRole,
  getUserRoles,
  addPermission,
  removePermission,
  getRolePermissions,
  getAllPolicies
};
