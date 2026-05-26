const logger = require("../utils/logger");
const jwt = require("jsonwebtoken");
const {
  isAccessTokenSessionValid,
  touchUserSession,
} = require("../services/userSessionValidation");

const verifyToken = async (req, res, next) => {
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
    
    const accountType =
      decoded.account_type === 'sso' || decoded.auth_provider === 'keycloak'
        ? 'sso'
        : 'local';
    const userId =
      accountType === 'sso'
        ? decoded.sso_user_id || decoded.user_id
        : decoded.user_id || decoded.admin_id;
    const sessionId = decoded.session_id;
    const jwtId = decoded.jwt_id;

    if (!userId || !sessionId || !jwtId) {
      return res.status(401).json({
        error: "Unauthorized",
        code: "SESSION_REQUIRED",
        message:
          "This token is not bound to a server session. Please sign in again.",
      });
    }

    const sessionOk = await isAccessTokenSessionValid(
      userId,
      sessionId,
      jwtId,
      accountType
    );
    if (!sessionOk) {
      return res.status(401).json({
        error: "Unauthorized",
        code: "SESSION_EXPIRED",
        message:
          "Your session has expired or is no longer active. Please sign in again.",
      });
    }

    await touchUserSession(userId, sessionId, accountType);

    req.user = {
      userId,
      ssoUserId: decoded.sso_user_id || (accountType === 'sso' ? userId : null),
      accountType,
      realm: decoded.realm || decoded.keycloak_realm || null,
      username: decoded.username,
      email: decoded.email,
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
      sessionId,
      jwtId,
    };
    console.log("req.user", req.user);
    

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
