const express = require('express');
const { body, param } = require('express-validator');
const authController = require('../controllers/auth.controller');
const validate = require('../middleware/validate');
const { authRouterAuth } = require('../middleware/auth');

const router = express.Router();
router.use(authRouterAuth);

// Authorization check endpoint
router.post('/check', 
  validate([
    body('subject').notEmpty().withMessage('Subject is required'),
    body('object').notEmpty().withMessage('Object is required'),
    body('action').notEmpty().withMessage('Action is required'),
    body('type').optional().isIn(['rbac', 'abac']).withMessage('Type must be rbac or abac'),
    body('environment').optional().isObject().withMessage('Environment must be an object')
  ]),
  authController.checkAuthorization
);

// Bulk authorization check
router.post('/check-bulk',
  validate([
    body('requests').isArray({ min: 1 }).withMessage('Requests must be a non-empty array'),
    body('requests.*.subject').notEmpty().withMessage('Subject is required for each request'),
    body('requests.*.object').notEmpty().withMessage('Object is required for each request'),
    body('requests.*.action').notEmpty().withMessage('Action is required for each request'),
    body('requests.*.type').optional().isIn(['rbac', 'abac']).withMessage('Type must be rbac or abac'),
    body('requests.*.environment').optional().isObject().withMessage('Environment must be an object')
  ]),
  authController.checkBulkAuthorization
);

// Get user permissions
router.get('/permissions/:userId',
  validate([
    param('userId').notEmpty().withMessage('User ID is required')
  ]),
  authController.getUserPermissions
);

// System statistics
router.get('/stats',
  authController.getSystemStats
);

// Clear cache (admin only)
router.post('/cache/clear',
  authController.clearCache
);

// Get audit logs
router.get('/audit-logs',
  authController.getAuditLogs
);

module.exports = router;
