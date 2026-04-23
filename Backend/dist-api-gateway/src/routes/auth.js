const express = require('express');
const { body, param, query } = require('express-validator');
const { asyncHandler } = require('../middleware/errorHandler');
const authIntegration = require('../services/authIntegration');
const logger = require('../utils/logger');
const { verifyToken } = require('../middleware/verifyTokenMiddleware');

const router = express.Router();
const { enforceLicense, enforceLicenseSIEM, enforcePlatformProductLicense } = require('../middleware/licenseMiddleware');

// Add JSON parsing middleware specifically for auth routes
router.use(express.json({ limit: '10mb' }));

/**
 * Authentication Routes
 */

// Get all roles
router.get('/roles',
  asyncHandler(async (req, res) => {
    const result = await authIntegration.getAllRoles();

    logger.info('All roles retrieved via gateway', {
      roleCount: result.roles?.length || 0
    });

    res.json(result);
  })
);

// Get all users
router.get('/users',
  asyncHandler(async (req, res) => {
    const result = await authIntegration.getAllUsers();

    logger.info('All users retrieved via gateway', {
      userCount: result.users?.length || 0
    });

    res.json(result);
  })
);

// Get Keycloak SSO authorization URL
router.get('/sso/tbiam/url',
  asyncHandler(async (req, res) => {
    const authUrl = authIntegration.getKeycloakAuthUrl();

    logger.info('Keycloak SSO URL generated');

    res.json({
      authUrl,
      message: 'Keycloak SSO URL generated successfully'
    });
  })
);

// Keycloak SSO callback
router.post('/sso/tbiam/callback',
  [
    body('code').notEmpty().withMessage('Authorization code is required')
  ],
  asyncHandler(async (req, res) => {
    const { code } = req.body;

    const result = await authIntegration.keycloakLogin(code);

    logger.info('Keycloak SSO login successful via gateway', {
      userId: result.user?.user_id,
      email: result.user?.user_email
    });

    res.json(result);
  })
);

// Refresh Keycloak token
router.post('/sso/tbiam/refresh',
  [
    body('refreshToken').notEmpty().withMessage('Refresh token is required')
  ],
  asyncHandler(async (req, res) => {
    const { refreshToken } = req.body;

    const result = await authIntegration.refreshKeycloakToken(refreshToken);

    logger.info('Keycloak token refreshed via gateway');

    res.json(result);
  })
);

// Keycloak SSO logout
router.post('/sso/tbiam/logout',
  [
    body('refreshToken').notEmpty().withMessage('Refresh token is required')
  ],
  asyncHandler(async (req, res) => {
    const { refreshToken } = req.body;

    const result = await authIntegration.keycloakLogout(refreshToken);

    logger.info('Keycloak SSO logout via gateway');

    res.json(result);
  })
);

// Keycloak ROPC (Resource Owner Password Credentials) login
router.post('/sso/tbiam/ropc',
  [
    body('username').notEmpty().withMessage('Username is required'),
    body('password').notEmpty().withMessage('Password is required')
  ],
  asyncHandler(async (req, res) => {
    const { username, password } = req.body;

    const result = await authIntegration.keycloakRopcLogin(username, password);

    console.log("result in ropc>>>>>>>", result);

    logger.info('Keycloak ROPC login successful via gateway', {
      username: result.user?.user_name,
      email: result.user?.user_email,
      tbpamTokenAvailable: !!result.tbpamToken
    });

    res.json(result);
  })
);

// User registration
router.post('/register',
  enforcePlatformProductLicense({ type: 'user' }),
  [
    body('username').notEmpty().withMessage('Username is required'),
    body('email').isEmail().withMessage('Valid email is required'),
    body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
    body('user_contact').optional().isString().withMessage('User contact must be a string'),
    body('first_name').notEmpty().withMessage('First name is required'),
    body('last_name').notEmpty().withMessage('Last name is required'),
    body('user_active_status').optional().isBoolean().withMessage('User active status must be a boolean'),
    body('groups').optional().isArray().withMessage('Groups must be an array'),
    body('roles').optional().isArray().withMessage('Roles must be an array')
  ],
  asyncHandler(async (req, res) => {
    const {
      username,
      email,
      password,
      user_contact,
      first_name,
      last_name,
      user_active_status,
      groups,
      roles,
      admin_id
    } = req.body;
    console.log('req.body in register> ', req.body);

    const result = await authIntegration.registerUser({
      username,
      email,
      password,
      user_contact,
      first_name,
      last_name,
      user_active_status,
      groups,
      roles,
      admin_id: admin_id || null
    });

    logger.info('User registered via gateway', {
      email,
      username,
      userId: result.user?.user_id
    });

    res.status(201).json(result);
  })
);

// User login
router.post('/login',
  [
    body('email').isEmail().withMessage('Valid email is required'),
    body('password').notEmpty().withMessage('Password is required'),
    body('useLdap').optional().isBoolean().withMessage('Use LDAP must be a boolean')
  ],
  asyncHandler(async (req, res) => {
    const { email, password, useLdap, username } = req.body;

    const result = await authIntegration.loginUser({
      username,
      password,
      useLdap
    });

    logger.info('User logged in via gateway', {
      email,
      userId: result.user?.user_id,
      useLdap: useLdap || false,
      tbpamTokenAvailable: !!result.tbpamToken
    });

    res.json(result);
  })
);

// User logout
// router.post('/logout',
//   [
//     body('token').optional().isString().withMessage('Token must be a string')
//   ],
//   asyncHandler(async (req, res) => {
//     const token = req.body.token || req.headers.authorization?.replace('Bearer ', '');

//     if (!token) {
//       return res.status(400).json({
//         error: 'Token is required',
//         code: 'TOKEN_REQUIRED'
//       });
//     }

//     const result = await authIntegration.logoutUser(token);

//     logger.info('User logged out via gateway');

//     res.json(result);
//   })
// );

router.post('/logout',
  verifyToken,
  asyncHandler(async (req, res) => {
    const { token } = req.body;
    res.json({
      message: 'Logout successful',

    });
  })
);

// Refresh authentication token
router.post('/refresh-token',
  [
    body('token').notEmpty().withMessage('Refresh token is required')
  ],
  asyncHandler(async (req, res) => {
    const { token } = req.body;

    // Get token from Authorization header
    const authToken = req.headers.authorization?.replace('Bearer ', '');
    if (!authToken) {
      return res.status(401).json({
        error: 'Authentication token required',
        code: 'TOKEN_REQUIRED'
      });
    }

    const result = await authIntegration.refreshToken(token, authToken);

    logger.info('Token refreshed via gateway', {
      userId: result.user?.user_id
    });

    res.json(result);
  })
);

// Change password
router.post('/change-password',
  [
    body('oldPassword').notEmpty().withMessage('Old password is required'),
    body('newPassword').isLength({ min: 6 }).withMessage('New password must be at least 6 characters')
  ],
  asyncHandler(async (req, res) => {
    const { oldPassword, newPassword } = req.body;

    // Get user from token (assuming middleware extracts user)
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (!token) {
      return res.status(401).json({
        error: 'Authentication token required',
        code: 'TOKEN_REQUIRED'
      });
    }

    const result = await authIntegration.changePassword(token, oldPassword, newPassword);

    logger.info('Password changed via gateway', {
      userId: result.user?.user_id
    });

    res.json(result);
  })
);

// Update user status
router.patch('/:userId/status',
  // [
  //   param('userId').isUUID().withMessage('Valid user ID is required'),
  //   body('status').isInt({ min: 0, max: 1 }).withMessage('Status must be 0 or 1')
  // ],
  asyncHandler(async (req, res) => {
    const { userId } = req.params;
    const { status } = req.body;

    // Get token from Authorization header
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (!token) {
      return res.status(401).json({
        error: 'Authentication token required',
        code: 'TOKEN_REQUIRED'
      });
    }

    const result = await authIntegration.updateUserStatus(userId, status, token);

    logger.info('User status updated via gateway', {
      userId,
      status,
      updatedBy: 'user'
    });

    res.json(result);
  })
);

// Update user
router.put('/:userId',
  [
    param('userId').isUUID().withMessage('VaSlid user ID is required'),
    body('username').optional().isString().withMessage('Username must be a string'),
    body('email').optional().isEmail().withMessage('Valid email is required'),
    body('password').optional().isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
    body('roles').optional().isArray().withMessage('Roles must be an array'),
    body('user_active_status').optional().isBoolean().withMessage('User active status must be a boolean'),
    body('user_contact').optional().isString().withMessage('User contact must be a string'),
    body('first_name').optional().isString().withMessage('First name must be a string'),
    body('last_name').optional().isString().withMessage('Last name must be a string'),
    body('groups').optional().isArray().withMessage('Groups must be an array')
  ],
  asyncHandler(async (req, res) => {
    const { userId } = req.params;
    const {
      username,
      email,
      password,
      roles,
      user_active_status,
      user_contact,
      first_name,
      last_name,
      groups
    } = req.body;

    // Get token from Authorization header
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (!token) {
      return res.status(401).json({
        error: 'Authentication token required',
        code: 'TOKEN_REQUIRED'
      });
    }

    const userData = {
      username,
      email,
      password,
      roles,
      user_active_status,
      user_contact,
      first_name,
      last_name,
      groups
    };

    // Remove undefined values
    Object.keys(userData).forEach(key => {
      if (userData[key] === undefined) {
        delete userData[key];
      }
    });

    const result = await authIntegration.updateUser(userId, userData, token);

    logger.info('User updated via gateway', {
      userId,
      username,
      email,
      updatedBy: 'user'
    });

    res.json(result);
  })
);

// Delete user
router.delete('/:userId',
  [
    param('userId').isUUID().withMessage('Valid user ID is required'),
    body('roles').optional().isArray().withMessage('Roles must be an array')
  ],
  asyncHandler(async (req, res) => {
    const { userId } = req.params;
    const { roles } = req.body;

    // Get token from Authorization header
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (!token) {
      return res.status(401).json({
        error: 'Authentication token required',
        code: 'TOKEN_REQUIRED'
      });
    }

    const result = await authIntegration.deleteUser(userId, roles, token);

    logger.info('User deleted via gateway', {
      userId,
      deletedBy: 'user'
    });

    res.json(result);
  })
);

module.exports = router;
