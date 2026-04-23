const express = require('express');
const { body, param } = require('express-validator');
const rbacController = require('../controllers/rbac.controller');
const validate = require('../middleware/validate');
const { optionalAuth } = require('../middleware/auth');

const router = express.Router();

// Role management
router.post('/roles',
  optionalAuth,
  validate([
    body('role').notEmpty().withMessage('Role is required'),
    body('inheritedRole').optional().isString().withMessage('Inherited role must be a string'),
    body('product').optional().custom((value) => {
      if (value === null || value === undefined) return true;
      if (typeof value === 'string') return true;
      if (Array.isArray(value)) return true;
      throw new Error('Product must be a string, array, or null');
    }).withMessage('Product must be a string, array, or null'),
    body('status').optional().isIn(['active', 'inactive']).withMessage('Status must be active or inactive'),
    body('description').optional().isString().withMessage('Description must be a string')
  ]),
  rbacController.addRole
);

router.delete('/roles/:role',
  optionalAuth,
  validate([
    param('role').notEmpty().withMessage('Role is required')
  ]),
  rbacController.removeRole
);

router.get('/roles',
  optionalAuth,
  rbacController.getAllRoles
);
router.get('/dropdown-roles',
  optionalAuth,
  rbacController.dropdownRoles
);

router.get('/roles/:role',
  optionalAuth,
  validate([
    param('role').notEmpty().withMessage('Role is required')
  ]),
  rbacController.getRole
);

router.put('/roles/:role',
  optionalAuth,
  validate([
    param('role').notEmpty().withMessage('Role is required'),
    body('product').optional().custom((value) => {
      if (value === null || value === undefined) return true;
      if (typeof value === 'string') return true;
      if (Array.isArray(value)) return true;
      throw new Error('Product must be a string, array, or null');
    }).withMessage('Product must be a string, array, or null'),
    body('status').optional().isIn(['active', 'inactive']).withMessage('Status must be active or inactive'),
    body('description').optional().isString().withMessage('Description must be a string'),
    body('inheritedRole').optional().isString().withMessage('Inherited role must be a string')
  ]),
  rbacController.updateRole
);

// Activate role endpoint
router.patch('/roles/:role/activate',
  optionalAuth,
  validate([
    param('role').notEmpty().withMessage('Role is required')
  ]),
  rbacController.activateRole
);

// Deactivate role endpoint
router.patch('/roles/:role/deactivate',
  optionalAuth,
  validate([
    param('role').notEmpty().withMessage('Role is required')
  ]),
  rbacController.deactivateRole
);

// User role assignment
router.post('/users/:userId/roles',
  optionalAuth,
  validate([
    param('userId').notEmpty().withMessage('User ID is required'),
    body('role').notEmpty().withMessage('Role is required')
  ]),
  rbacController.assignUserRole
);

router.delete('/users/:userId/roles/:role',
  optionalAuth,
  validate([
    param('userId').notEmpty().withMessage('User ID is required'),
    param('role').notEmpty().withMessage('Role is required')
  ]),
  rbacController.removeUserRole
);

router.get('/users/:userId/roles',
  optionalAuth,
  validate([
    param('userId').notEmpty().withMessage('User ID is required')
  ]),
  rbacController.getUserRoles
);

// Permission management
router.post('/permissions',
  optionalAuth,
  validate([
    body('subject').notEmpty().withMessage('Subject is required'),
    body('object').notEmpty().withMessage('Object is required'),
    body('action').notEmpty().withMessage('Action is required'),
    body('effect').optional().isIn(['allow', 'deny']).withMessage('Effect must be allow or deny')
  ]),
  rbacController.addPermission
);

router.delete('/permissions',
  optionalAuth,
  validate([
    body('subject').notEmpty().withMessage('Subject is required'),
    body('object').notEmpty().withMessage('Object is required'),
    body('action').notEmpty().withMessage('Action is required')
  ]),
  rbacController.removePermission
);

router.get('/roles/:role/permissions',
  optionalAuth,
  validate([
    param('role').notEmpty().withMessage('Role is required')
  ]),
  rbacController.getRolePermissions
);

// Get all policies
router.get('/policies',
  optionalAuth,
  rbacController.getAllPolicies
);

module.exports = router;
