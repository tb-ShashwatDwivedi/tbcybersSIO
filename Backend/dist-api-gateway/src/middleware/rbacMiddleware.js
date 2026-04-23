const jwt = require('jsonwebtoken');
const logger = require('../utils/logger');
const config = require('../config/config');

/**
 * RBAC Middleware for TBSIEM Services
 * 
 * This middleware handles role-based access control for TBSIEM endpoints.
 * It supports two user types:
 * - 'user': Can only perform GET operations
 * - 'admin': Can perform GET, POST, PUT, PATCH, DELETE operations
 */

/**
 * JWT Token verification and user extraction
 */
const verifyToken = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    console.log("authorization token " , req.headers?.authorization)
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        error: 'Access token required',
        code: 'TOKEN_REQUIRED',
        message: 'Authorization header with Bearer token is required'
      });
    }

    const token = authHeader.substring(7); // Remove 'Bearer ' prefix
    
    // Log raw token for debugging
    console.log('🔑 Raw JWT Token received:', token.substring(0, 50) + '...');
    
    if (!token) {
      return res.status(401).json({
        error: 'Access token required',
        code: 'TOKEN_REQUIRED',
        message: 'Token cannot be empty'
      });
    }

    // Verify JWT token
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'supersecretkey');
    
    // Log decoded token information
    // console.log('🔐 Decoded JWT Token:', {
    //   user_id: decoded.user_id,
    //   roles: decoded.roles,
    //   groups: decoded.groups,
    //   iat: decoded.iat,
    //   exp: decoded.exp,
    //   fullToken: decoded
    // });
    
    // Extract user information from token with better validation
    req.user = {
      userId: decoded.user_id,
      roles: Array.isArray(decoded.roles) ? decoded.roles : (decoded.roles ? [decoded.roles] : []),
      groups: Array.isArray(decoded.groups) ? decoded.groups : (decoded.groups ? [decoded.groups] : [])
    };

    logger.debug('Token verified successfully', {
      userId: req.user.userId,
      roles: req.user.roles
    });

    next();
  } catch (error) {
    logger.error('Token verification failed', {
      error: error.message,
      token: req.headers.authorization ? 'present' : 'missing'
    });

    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({
        error: 'Invalid token',
        code: 'INVALID_TOKEN',
        message: 'The provided token is invalid or malformed'
      });
    }

    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        error: 'Token expired',
        code: 'TOKEN_EXPIRED',
        message: 'The provided token has expired'
      });
    }

    return res.status(401).json({
      error: 'Authentication failed',
      code: 'AUTH_FAILED',
      message: 'Token verification failed'
    });
  }
};

/**
 * Check if user has required role for TBSIEM access
 */
const checkTbsiemRole = (req, res, next) => {
  try {
    const userRoles = req.user.roles || [];
    
    // Check if user has any valid TBSIEM role
    const validRoles = ['admin', 'user'];
    const hasValidRole = userRoles.some(role => validRoles.includes(role));
    
    if (!hasValidRole) {
      logger.warn('User attempted TBSIEM access without valid role', {
        userId: req.user.userId,
        userRoles: userRoles
      });
      
      return res.status(403).json({
        error: 'Access denied',
        code: 'INSUFFICIENT_ROLE',
        message: 'User does not have required role for TBSIEM access'
      });
    }

    // Store role information for further processing
    if (userRoles.includes('admin')) {
      req.user.tbsiemRole = 'admin';
    } else if (userRoles.includes('soc_analyst')) {
      req.user.tbsiemRole = 'soc_analyst';
    } else if (userRoles.includes('read_only')) {
      req.user.tbsiemRole = 'read_only';
    } else {
      req.user.tbsiemRole = 'user';
    }
    
    logger.debug('TBSIEM role check passed', {
      userId: req.user.userId,
      tbsiemRole: req.user.tbsiemRole
    });

    next();
  } catch (error) {
    logger.error('TBSIEM role check failed', {
      error: error.message,
      userId: req.user?.userId
    });

    return res.status(500).json({
      error: 'Authorization check failed',
      code: 'AUTH_CHECK_FAILED',
      message: 'Internal error during authorization check'
    });
  }
};

/**
 * Check HTTP method permissions based on user role
 */
const checkMethodPermission = (req, res, next) => {
  try {
    const method = req.method;
    const userRole = req.user.tbsiemRole;
    
    // Define permissions based on role
    const permissions = {
      'user': ['GET'],
      'admin': ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']
    };

    const allowedMethods = permissions[userRole] || [];
    
    if (!allowedMethods.includes(method)) {
      logger.warn('User attempted unauthorized HTTP method', {
        userId: req.user.userId,
        userRole: userRole,
        attemptedMethod: method,
        allowedMethods: allowedMethods
      });

      return res.status(403).json({
        error: 'Method not allowed',
        code: 'METHOD_NOT_ALLOWED',
        message: `User with role '${userRole}' is not authorized to perform ${method} operations`,
        allowedMethods: allowedMethods
      });
    }

    logger.debug('HTTP method permission check passed', {
      userId: req.user.userId,
      userRole: userRole,
      method: method
    });

    next();
  } catch (error) {
    logger.error('Method permission check failed', {
      error: error.message,
      userId: req.user?.userId,
      method: req.method
    });

    return res.status(500).json({
      error: 'Permission check failed',
      code: 'PERMISSION_CHECK_FAILED',
      message: 'Internal error during permission check'
    });
  }
};

/**
 * Log access attempt for audit purposes
 */
const logAccessAttempt = (req, res, next) => {
  try {
    const accessInfo = {
      userId: req.user.userId,
      userRole: req.user.tbsiemRole,
      method: req.method,
      path: req.path,
      query: req.query,
      timestamp: new Date().toISOString(),
      ip: req.ip || req.connection.remoteAddress,
      userAgent: req.get('User-Agent')
    };

    logger.info('TBSIEM access attempt', accessInfo);
    
    // Store access info for potential audit logging
    req.accessInfo = accessInfo;
    
    next();
  } catch (error) {
    logger.error('Failed to log access attempt', {
      error: error.message,
      userId: req.user?.userId
    });
    
    // Don't block the request if logging fails
    next();
  }
};

/**
 * Main RBAC middleware for TBSIEM services
 * Combines all the above middleware functions
 */
const tbsiemRbacMiddleware = [
  verifyToken,
  checkTbsiemRole,
  checkMethodPermission,
  logAccessAttempt
];

/**
 * Middleware specifically for GET-only endpoints (user role)
 */
const tbsiemReadOnlyMiddleware = [
  verifyToken,
  checkTbsiemRole,
  (req, res, next) => {
    // Override method check to only allow GET
    if (req.method !== 'GET') {
      return res.status(403).json({
        error: 'Method not allowed',
        code: 'METHOD_NOT_ALLOWED',
        message: 'This endpoint only supports GET operations',
        allowedMethods: ['GET']
      });
    }
    next();
  },
  logAccessAttempt
];

/**
 * Middleware for admin-only endpoints
 */
const tbsiemAdminOnlyMiddleware = [
  verifyToken,
  (req, res, next) => {
    const userRoles = req.user.roles || [];
    
    if (!userRoles.includes('admin')) {
      logger.warn('Non-admin user attempted admin-only endpoint', {
        userId: req.user.userId,
        userRoles: userRoles,
        path: req.path
      });
      
      return res.status(403).json({
        error: 'Access denied',
        code: 'ADMIN_REQUIRED',
        message: 'This endpoint requires admin privileges'
      });
    }
    
    req.user.tbsiemRole = 'admin';
    next();
  },
  checkMethodPermission,
  logAccessAttempt
];

module.exports = {
  verifyToken,
  checkTbsiemRole,
  checkMethodPermission,
  logAccessAttempt,
  tbsiemRbacMiddleware,
  tbsiemReadOnlyMiddleware,
  tbsiemAdminOnlyMiddleware
};
