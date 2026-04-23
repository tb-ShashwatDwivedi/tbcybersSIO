
const logger = require("../utils/logger");
const jwt = require("jsonwebtoken");
// const verifyToken = (req, res, next) => {
//     try {
//         const authHeader = req.headers.authorization;
//         if (!authHeader || !authHeader.startsWith('Bearer ')) {
//             return res.status(401).json({
//                 error: 'Access token required',
//                 code: 'TOKEN_REQUIRED',
//                 message: 'Authorization header with Bearer token is required'
//             });
//         }
//         const token = authHeader.substring(7);

//         const decoded = jwt.verify(token, process.env.JWT_SECRET || 'supersecretkey')
//         req.user = {
//             userId: decoded.user_id,
//             username: decoded.username,
//             roles: Array.isArray(decoded.roles) ? decoded.roles : (decoded.roles ? [decoded.roles] : []),
//             groups: Array.isArray(decoded.groups) ? decoded.groups : (decoded.groups ? [decoded.groups] : [])
//         };

//         logger.debug('Token verified successfully', { userId: req.user.userId, roles: req.user.roles });
//         next();
//     } catch (error) {
//         logger.error('Token verification failed ', { error: error.message, token: req.headers.authorization ? 'present' : 'missing' });
//         if (error.name === 'JsonWebTokenError') {
//             return res.status(401).json({ error: 'Invalid token', code: 'INVALID_TOKEN', message: 'The provided token is invalid or malformed' });
//         }
//         if (error.name === 'TokenExpiredError') {
//             return res.status(401).json({ error: 'Token expired', code: 'TOKEN_EXPIRED', message: 'The provided token has expired' });
//         }
//         return res.status(401).json({ error: 'Authentication failed', code: 'AUTH_FAILED', message: 'Token verification failed' });
//     }
// };
const verifyToken = (req, res, next) => {
    try {
      let token = null;
      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith("Bearer ")) {
        token = authHeader.substring(7);
      }
      if (!token && req.query.token) {
        token = req.query.token;
      }
  
      if (!token) {
        return res.status(401).json({
          error: "Access token required",
          code: "TOKEN_REQUIRED",
          message: "Authorization token is required",
        });
      }
  
      const decoded = jwt.verify(
        token,
        process.env.JWT_SECRET || "supersecretkey"
      );
  
      req.user = {
        userId: decoded.user_id,
        username: decoded.username,
        roles: Array.isArray(decoded.roles)
          ? decoded.roles
          : decoded.roles
          ? [decoded.roles]
          : [],
        groups: Array.isArray(decoded.groups)
          ? decoded.groups
          : decoded.groups
          ? [decoded.groups]
          : [],
      };
  
      logger.debug("Token verified successfully", {
        userId: req.user.userId,
        roles: req.user.roles,
      });
  
      next();
    } catch (error) {
      logger.error("Token verification failed", {
        error: error.message,
      });
  
      if (error.name === "JsonWebTokenError") {
        return res.status(401).json({
          error: "Invalid token",
          code: "INVALID_TOKEN",
        });
      }
  
      if (error.name === "TokenExpiredError") {
        return res.status(401).json({
          error: "Token expired",
          code: "TOKEN_EXPIRED",
        });
      }
  
      return res.status(401).json({
        error: "Authentication failed",
        code: "AUTH_FAILED",
      });
    }
  };

module.exports = { verifyToken };