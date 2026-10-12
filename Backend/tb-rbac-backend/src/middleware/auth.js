const jwt = require('jsonwebtoken');
const httpStatus = require('http-status');
const ApiError = require('../utils/ApiError');
const logger = require('../utils/logger');

require('dotenv').config();

const getJwtSecret = () =>
  process.env.JWT_SECRET || process.env.JWT_ACCESS_SECRET || 'supersecretkey';

const getJwtAlgorithm = () => process.env.JWT_ALGORITHM || 'HS256';

const extractAccessToken = (req) => {
  const authHeader = req.headers.authorization;
  if (authHeader && String(authHeader).startsWith('Bearer ')) {
    const fromBearer = String(authHeader).substring(7).trim();
    if (fromBearer) return fromBearer;
  }

  const headerToken =
    req.headers.access_token ||
    req.headers['access-token'] ||
    req.headers['x-access-token'];
  if (headerToken && String(headerToken).trim()) {
    return String(headerToken).trim();
  }

  const queryToken = req.query?.access_token || req.query?.token;
  if (queryToken && String(queryToken).trim()) {
    return String(queryToken).trim();
  }

  const bodyToken = req.body?.access_token || req.body?.accessToken;
  if (bodyToken && String(bodyToken).trim()) {
    return String(bodyToken).trim();
  }

  return null;
};

const decodedHasUserId = (decoded) => {
  const userId = decoded.user_id ?? decoded.sso_user_id;
  if (userId == null) return false;
  return String(userId).trim() !== '';
};

const attachUserFromDecoded = (req, decoded) => {
  const accountType =
    decoded.account_type === 'sso' || decoded.auth_provider === 'keycloak'
      ? 'sso'
      : 'local';
  const userId =
    accountType === 'sso'
      ? decoded.sso_user_id || decoded.user_id
      : decoded.user_id || decoded.admin_id;

  req.user = {
    ...decoded,
    userId,
    accountType,
    sessionId: decoded.session_id,
    jwtId: decoded.jwt_id,
    roles: Array.isArray(decoded.roles)
      ? decoded.roles
      : decoded.roles
        ? [decoded.roles]
        : [],
    groups: Array.isArray(decoded.groups)
      ? decoded.groups
      : decoded.groups
        ? [decoded.groups]
        : []
  };
};

const verifyAccessTokenString = (token) => {
  const decoded = jwt.verify(token, getJwtSecret(), {
    algorithms: [getJwtAlgorithm()]
  });
  if (!decodedHasUserId(decoded)) {
    const err = new Error('Token payload missing user_id');
    err.name = 'JsonWebTokenError';
    throw err;
  }
  return decoded;
};

const matchSkipRules = (req, rules) => {
  const path = req.path || '';
  const method = String(req.method || 'GET').toUpperCase();
  return rules.some(
    (rule) => rule.methods.includes(method) && rule.pattern.test(path)
  );
};

/**
 * RBAC routes for service-to-service calls (no end-user JWT).
 * List roles: use GET /internal/roles instead of GET /roles.
 */
const RBAC_AUTH_SKIP_RULES = [
  {
    methods: ['POST'],
    pattern: /^\/catalog\/external-users\/[^/]+\/sync-roles\/?$/
  },
  {
    methods: ['POST'],
    pattern: /^\/catalog\/sso-user-role-mappings\/sync\/?$/
  },
  {
    methods: ['GET'],
    pattern: /^\/catalog\/external-users\/[^/]+\/profile\/?$/
  },
  {
    methods: ['GET'],
    pattern: /^\/catalog\/sso-users\/[^/]+\/profile\/?$/
  },
  {
    methods: ['GET'],
    pattern: /^\/catalog\/external-user-role-mappings\/?$/
  },
  {
    methods: ['POST'],
    pattern: /^\/catalog\/external-user-role-mappings\/?$/
  },
  {
    methods: ['PATCH'],
    pattern: /^\/catalog\/external-user-role-mappings\/role\/[^/]+\/?$/
  },
  {
    methods: ['GET'],
    pattern: /^\/catalog\/permissions\/?$/
  },
  {
    methods: ['GET'],
    pattern: /^\/catalog\/roles\/\d+\/permissions\/?$/
  }
];

const AUTH_ROUTER_SKIP_RULES = [
  { methods: ['POST'], pattern: /^\/check\/?$/ },
  { methods: ['POST'], pattern: /^\/check-bulk\/?$/ }
];

const shouldSkipRbacAuth = (req) => matchSkipRules(req, RBAC_AUTH_SKIP_RULES);

const shouldSkipAuthRouterAuth = (req) =>
  matchSkipRules(req, AUTH_ROUTER_SKIP_RULES);

const verifyToken = (req, res, next) => {
  const token = extractAccessToken(req);
  if (!token) {
    return next(new ApiError(httpStatus.UNAUTHORIZED, 'Access token required'));
  }

  try {
    const decoded = verifyAccessTokenString(token);
    attachUserFromDecoded(req, decoded);
    next();
  } catch (error) {
    logger.error('Token verification failed:', error);

    if (error.name === 'TokenExpiredError') {
      return next(new ApiError(httpStatus.UNAUTHORIZED, 'Token expired'));
    }
    if (error.name === 'JsonWebTokenError') {
      return next(new ApiError(httpStatus.UNAUTHORIZED, 'Invalid token'));
    }
    return next(new ApiError(httpStatus.UNAUTHORIZED, 'Token verification failed'));
  }
};

const rbacRouterAuth = (req, res, next) => {
  if (shouldSkipRbacAuth(req)) {
    return next();
  }
  return verifyToken(req, res, next);
};

const authRouterAuth = (req, res, next) => {
  if (shouldSkipAuthRouterAuth(req)) {
    return next();
  }
  return verifyToken(req, res, next);
};

const optionalAuth = (req, res, next) => {
  const token = extractAccessToken(req);
  if (!token) {
    req.user = null;
    return next();
  }

  try {
    const decoded = verifyAccessTokenString(token);
    attachUserFromDecoded(req, decoded);
  } catch (error) {
    req.user = null;
  }
  next();
};

module.exports = {
  extractAccessToken,
  getJwtSecret,
  verifyToken,
  rbacRouterAuth,
  authRouterAuth,
  optionalAuth,
  shouldSkipRbacAuth,
  RBAC_AUTH_SKIP_RULES,
  AUTH_ROUTER_SKIP_RULES
};
