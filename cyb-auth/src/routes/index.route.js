const { Router } = require('express');
const authenticate = require('../middleware/authenticate');
const authorizeTenant = require('../middleware/authorize-tenant');
const validateRequest = require('../middleware/validate-request');

const authController = require('../controllers/auth.controller');
const userController = require('../controllers/user.controller');
const roleController = require('../controllers/role.controller');
const permissionController = require('../controllers/permission.controller');
const authorizationController = require('../controllers/authorization.controller');

const authValidator = require('../validators/auth.validator');
const userValidator = require('../validators/user.validator');
const roleValidator = require('../validators/role.validator');
const authorizationValidator = require('../validators/authorization.validator');

const router = Router();

router.post('/auth/login', validateRequest(authValidator.login), authController.login);
router.post('/auth/refresh', authController.refresh);
router.post('/auth/logout', authenticate, authController.logout);
router.get('/auth/me', authenticate, authController.me);

router.get('/users', authenticate, authorizeTenant, userController.list);
router.post(
  '/users',
  authenticate,
  authorizeTenant,
  validateRequest(userValidator.create),
  userController.create
);
router.get('/users/:id', authenticate, authorizeTenant, userController.getById);
router.patch('/users/:id', authenticate, authorizeTenant, userController.update);

router.get('/roles', authenticate, authorizeTenant, roleController.list);
router.post(
  '/roles',
  authenticate,
  authorizeTenant,
  validateRequest(roleValidator.create),
  roleController.create
);
router.patch('/roles/:id', authenticate, authorizeTenant, roleController.update);
router.post(
  '/roles/:id/permissions',
  authenticate,
  authorizeTenant,
  validateRequest(roleValidator.assignPermissions),
  roleController.assignPermissions
);
router.post(
  '/users/:id/roles',
  authenticate,
  authorizeTenant,
  validateRequest(roleValidator.assignToUser),
  roleController.assignToUser
);

router.get('/products', authenticate, permissionController.listProducts);
router.get('/permissions', authenticate, permissionController.list);

router.get(
  '/authorization/check',
  authenticate,
  authorizeTenant,
  validateRequest(authorizationValidator.check),
  authorizationController.check
);
router.post(
  '/authorization/evaluate',
  authenticate,
  authorizeTenant,
  validateRequest(authorizationValidator.evaluate),
  authorizationController.evaluate
);

module.exports = router;
