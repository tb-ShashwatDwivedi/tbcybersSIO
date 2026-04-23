const jwt = require('jsonwebtoken');
const logger = require('../utils/logger');

/**
 * RBAC Middleware for TBSYSLOG Services
 */

const verifyToken = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Access token required', code: 'TOKEN_REQUIRED', message: 'Authorization header with Bearer token is required' });
    }
    const token = authHeader.substring(7);
    console.log('🔑 Raw JWT Token received (TBSYSLOG):', token ? token.substring(0, 50) + '...' : token);
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'supersecretkey');
    req.user = {
      userId: decoded.user_id,
      roles: Array.isArray(decoded.roles) ? decoded.roles : (decoded.roles ? [decoded.roles] : []),
      groups: Array.isArray(decoded.groups) ? decoded.groups : (decoded.groups ? [decoded.groups] : [])
    };
    logger.debug('Token verified successfully (TBSYSLOG)', { userId: req.user.userId, roles: req.user.roles });
    next();
  } catch (error) {
    logger.error('Token verification failed (TBSYSLOG)', { error: error.message, token: req.headers.authorization ? 'present' : 'missing' });
    if (error.name === 'JsonWebTokenError') return res.status(401).json({ error: 'Invalid token', code: 'INVALID_TOKEN', message: 'The provided token is invalid or malformed' });
    if (error.name === 'TokenExpiredError') return res.status(401).json({ error: 'Token expired', code: 'TOKEN_EXPIRED', message: 'The provided token has expired' });
    return res.status(401).json({ error: 'Authentication failed', code: 'AUTH_FAILED', message: 'Token verification failed' });
  }
};

const checkSyslogRole = (req, res, next) => {
  try {
    const userRoles = req.user.roles || [];
    const validRoles = ['admin', 'user', 'sysadmin', 'read_only'];
    const hasValidRole = userRoles.some(role => validRoles.includes(role));
    if (!hasValidRole) {
      logger.warn('User attempted SYSLOG access without valid role', { userId: req.user.userId, userRoles });
      return res.status(403).json({ error: 'Access denied', code: 'INSUFFICIENT_ROLE', message: 'User does not have required role for SYSLOG access' });
    }
    if (userRoles.includes('admin')) req.user.syslogRole = 'admin';
    else if (userRoles.includes('sysadmin')) req.user.syslogRole = 'sysadmin';
    else if (userRoles.includes('read_only')) req.user.syslogRole = 'read_only';
    else req.user.syslogRole = 'user';
    logger.debug('SYSLOG role check passed', { userId: req.user.userId, syslogRole: req.user.syslogRole });
    next();
  } catch (error) {
    logger.error('SYSLOG role check failed', { error: error.message, userId: req.user?.userId });
    return res.status(500).json({ error: 'Authorization check failed', code: 'AUTH_CHECK_FAILED', message: 'Internal error during authorization check' });
  }
};

const checkMethodPermission = (req, res, next) => {
  try {
    const method = req.method;
    const userRole = req.user.syslogRole;
    const permissions = {
      'user': ['GET'],
      'read_only': ['GET'],
      'sysadmin': ['GET', 'POST'],
      'admin': ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']
    };
    const allowedMethods = permissions[userRole] || [];
    if (!allowedMethods.includes(method)) {
      logger.warn('User attempted unauthorized HTTP method (TBSYSLOG)', { userId: req.user.userId, userRole, attemptedMethod: method, allowedMethods });
      return res.status(403).json({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED', message: `User with role '${userRole}' is not authorized to perform ${method} operations`, allowedMethods });
    }
    logger.debug('HTTP method permission check passed (TBSYSLOG)', { userId: req.user.userId, userRole, method });
    next();
  } catch (error) {
    logger.error('Method permission check failed (TBSYSLOG)', { error: error.message, userId: req.user?.userId, method: req.method });
    return res.status(500).json({ error: 'Permission check failed', code: 'PERMISSION_CHECK_FAILED', message: 'Internal error during permission check' });
  }
};

const logAccessAttempt = (req, res, next) => {
  try {
    const accessInfo = {
      userId: req.user.userId,
      userRole: req.user.syslogRole,
      method: req.method,
      path: req.path,
      query: req.query,
      timestamp: new Date().toISOString(),
      ip: req.ip || req.connection.remoteAddress,
      userAgent: req.get('User-Agent')
    };
    logger.info('SYSLOG access attempt', accessInfo);
    req.accessInfo = accessInfo;
    next();
  } catch (error) {
    logger.error('Failed to log SYSLOG access attempt', { error: error.message, userId: req.user?.userId });
    next();
  }
};

const tbsyslogRbacMiddleware = [verifyToken, checkSyslogRole, checkMethodPermission, logAccessAttempt];
const tbsyslogReadOnlyMiddleware = [verifyToken, checkSyslogRole, (req, res, next) => { if (req.method !== 'GET') return res.status(403).json({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED', message: 'This endpoint only supports GET operations', allowedMethods: ['GET'] }); next(); }, logAccessAttempt];
const tbsyslogAdminOnlyMiddleware = [verifyToken, (req, res, next) => { const userRoles = req.user.roles || []; if (!userRoles.includes('admin')) { logger.warn('Non-admin user attempted admin-only SYSLOG endpoint', { userId: req.user.userId, userRoles, path: req.path }); return res.status(403).json({ error: 'Access denied', code: 'ADMIN_REQUIRED', message: 'This endpoint requires admin privileges' }); } req.user.syslogRole = 'admin'; next(); }, checkMethodPermission, logAccessAttempt];

module.exports = {
  verifyToken,
  checkSyslogRole,
  checkMethodPermission,
  logAccessAttempt,
  tbsyslogRbacMiddleware,
  tbsyslogReadOnlyMiddleware,
  tbsyslogAdminOnlyMiddleware
};
