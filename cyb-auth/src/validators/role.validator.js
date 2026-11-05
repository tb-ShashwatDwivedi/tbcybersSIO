const { body } = require('express-validator');

const create = [
  body('name').isString().trim().notEmpty(),
  body('description').optional().isString(),
  body('status').optional().isIn(['active', 'inactive']),
];

const assignPermissions = [
  body('permissionIds').isArray({ min: 1 }),
  body('permissionIds.*').isUUID(),
];

const assignToUser = [body('roleId').isUUID()];

module.exports = { create, assignPermissions, assignToUser };
