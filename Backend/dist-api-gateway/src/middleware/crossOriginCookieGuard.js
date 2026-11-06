const { getAccessTokenFromReq } = require('../utils/authCookies');
const { requestOrigin, isAllowedBrowserOrigin } = require('../utils/corsAllowlist');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * HttpOnly cookies with SameSite=None are sent cross-site; CORS alone does not stop
 * cookie-authenticated POST/PUT/PATCH/DELETE (Burp, curl, or malicious sites).
 * Require Origin/Referer to match ALLOWED_ORIGINS when the session cookie is used.
 */
const createCrossOriginCookieGuard = (allowedOrigins) => (req, res, next) => {
  if (SAFE_METHODS.has(String(req.method || 'GET').toUpperCase())) {
    return next();
  }
  if (!getAccessTokenFromReq(req)) {
    return next();
  }

  const origin = requestOrigin(req);
  if (!isAllowedBrowserOrigin(origin, allowedOrigins)) {
    return res.status(403).json({
      error: 'Forbidden',
      code: 'ORIGIN_NOT_ALLOWED',
      message:
        'Cross-origin request blocked: session cookie requires a trusted Origin or Referer.',
    });
  }
  return next();
};

module.exports = { createCrossOriginCookieGuard };
