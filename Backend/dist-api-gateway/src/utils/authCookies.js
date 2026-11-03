const cookie = require('cookie');
const jwt = require('jsonwebtoken');

const ACCESS_COOKIE = process.env.AUTH_ACCESS_COOKIE_NAME || 'cybersio_access_token';
const REFRESH_COOKIE = process.env.AUTH_REFRESH_COOKIE_NAME || 'cybersio_refresh_token';

const DEFAULT_ACCESS_MAX_AGE = 15 * 60;
const DEFAULT_REFRESH_MAX_AGE = 7 * 24 * 60 * 60;

const includeTokensInBody = () =>
  String(process.env.AUTH_TOKENS_IN_BODY || 'false').toLowerCase() === 'true';

const isSecureCookie = (req) => {
  if (process.env.AUTH_COOKIE_SECURE === 'false') return false;
  if (process.env.AUTH_COOKIE_SECURE === 'true') return true;
  if (req?.secure) return true;
  const proto = req?.headers?.['x-forwarded-proto'];
  if (typeof proto === 'string' && proto.split(',')[0].trim().toLowerCase() === 'https') {
    return true;
  }
  return (process.env.NODE_ENV || 'development') === 'production';
};

const baseCookieOptions = (req, maxAge) => {
  const opts = {
    httpOnly: true,
    secure: isSecureCookie(req),
    // Default none supports cross-origin UI→API; pair with crossOriginCookieGuard on the gateway.
    sameSite: process.env.AUTH_COOKIE_SAMESITE || 'none',
    path: process.env.AUTH_COOKIE_PATH || '/',
    maxAge,
  };
  const domain = (process.env.AUTH_COOKIE_DOMAIN || '').trim();
  if (domain) opts.domain = domain;
  return opts;
};

const maxAgeFromJwt = (token, fallbackSeconds) => {
  if (!token) return fallbackSeconds;
  try {
    const decoded = jwt.decode(token);
    if (decoded?.exp) {
      const remaining = decoded.exp - Math.floor(Date.now() / 1000);
      if (remaining > 0) return remaining;
    }
  } catch (_) {
    /* ignore */
  }
  return fallbackSeconds;
};

const parseReqCookies = (req) => cookie.parse(req?.headers?.cookie || '');

const getAccessTokenFromReq = (req) => {
  const cookies = parseReqCookies(req);
  const fromCookie = cookies[ACCESS_COOKIE];
  if (fromCookie && String(fromCookie).trim()) return String(fromCookie).trim();
  return null;
};

const getRefreshTokenFromReq = (req) => {
  const cookies = parseReqCookies(req);
  const fromCookie = cookies[REFRESH_COOKIE];
  if (fromCookie && String(fromCookie).trim()) return String(fromCookie).trim();
  return null;
};

const appendSetCookie = (res, name, value, req, maxAge) => {
  const serialized = cookie.serialize(name, value, baseCookieOptions(req, maxAge));
  const existing = res.getHeader('Set-Cookie');
  if (!existing) {
    res.setHeader('Set-Cookie', serialized);
    return;
  }
  const list = Array.isArray(existing) ? existing : [existing];
  res.setHeader('Set-Cookie', [...list, serialized]);
};

const setAuthCookies = (res, req, { accessToken, refreshToken } = {}) => {
  if (!res || !req) return;
  if (accessToken) {
    appendSetCookie(
      res,
      ACCESS_COOKIE,
      accessToken,
      req,
      maxAgeFromJwt(accessToken, DEFAULT_ACCESS_MAX_AGE)
    );
  }
  if (refreshToken) {
    appendSetCookie(
      res,
      REFRESH_COOKIE,
      refreshToken,
      req,
      maxAgeFromJwt(refreshToken, DEFAULT_REFRESH_MAX_AGE)
    );
  }
};

const clearAuthCookies = (res, req) => {
  if (!res || !req) return;
  const clearOpts = { ...baseCookieOptions(req, 0), maxAge: 0, expires: new Date(0) };
  const serializedAccess = cookie.serialize(ACCESS_COOKIE, '', clearOpts);
  const serializedRefresh = cookie.serialize(REFRESH_COOKIE, '', clearOpts);
  res.setHeader('Set-Cookie', [serializedAccess, serializedRefresh]);
};

const stripAuthTokensFromPayload = (payload) => {
  if (!payload || typeof payload !== 'object') return payload;
  if (includeTokensInBody()) return payload;
  const copy = { ...payload };
  delete copy.token;
  delete copy.refreshToken;
  return copy;
};

/**
 * Set HttpOnly session cookies and send JSON (tokens omitted from body unless AUTH_TOKENS_IN_BODY=true).
 */
const sendAuthJson = (res, req, payload, statusCode = 200) => {
  const body = payload && typeof payload === 'object' ? { ...payload } : {};
  const accessToken = body.token;
  const refreshToken = body.refreshToken;
  setAuthCookies(res, req, { accessToken, refreshToken });
  res.status(statusCode).json(stripAuthTokensFromPayload(body));
};

module.exports = {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  includeTokensInBody,
  getAccessTokenFromReq,
  getRefreshTokenFromReq,
  setAuthCookies,
  clearAuthCookies,
  stripAuthTokensFromPayload,
  sendAuthJson,
};
