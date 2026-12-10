import { env } from '../config/env.js';

export const ACCESS_COOKIE = 'cybersio_access_token';
export const REFRESH_COOKIE = 'cybersio_refresh_token';

export function parseCookies(header) {
  const out = {};
  if (!header || typeof header !== 'string') return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (!key) continue;
    const raw = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(raw);
    } catch {
      out[key] = raw;
    }
  }
  return out;
}

export function getCookie(req, name) {
  const cookies = parseCookies(req.headers?.cookie);
  const value = cookies[name];
  return value || undefined;
}

function cookieSecure() {
  if (env.cookieSameSite === 'none') return true;
  return env.nodeEnv === 'production' || env.serverType === 'https';}

function baseAttrs({ maxAgeSeconds, clearing = false } = {}) {
  const parts = ['Path=/', 'HttpOnly', `SameSite=${env.cookieSameSite}`];
  if (cookieSecure()) parts.push('Secure');
  if (env.cookieDomain) parts.push(`Domain=${env.cookieDomain}`);
  if (clearing) {
    parts.push('Max-Age=0');
  } else if (typeof maxAgeSeconds === 'number') {
    parts.push(`Max-Age=${maxAgeSeconds}`);
  }
  return parts.join('; ');
}

function serialize(name, value, attrs) {
  return `${name}=${encodeURIComponent(value)}; ${attrs}`;
}

function appendSetCookie(res, line) {
  const prev = res.getHeader('Set-Cookie');
  if (!prev) {
    res.setHeader('Set-Cookie', [line]);
    return;
  }
  const list = Array.isArray(prev) ? prev : [prev];
  res.setHeader('Set-Cookie', [...list, line]);
}

export function setAuthCookies(res, { accessToken, refreshToken }) {
  if (accessToken) {
    appendSetCookie(
      res,
      serialize(ACCESS_COOKIE, accessToken, baseAttrs({ maxAgeSeconds: env.cookieAccessTtlSeconds ?? env.jwtAccessTtlSeconds }))
    );
  }
  if (refreshToken) {
    appendSetCookie(
      res,
      serialize(REFRESH_COOKIE, refreshToken, baseAttrs({ maxAgeSeconds: env.jwtRefreshTtlSeconds }))
    );
  }
}

export function clearAuthCookies(res) {
  const attrs = baseAttrs({ clearing: true });
  appendSetCookie(res, serialize(ACCESS_COOKIE, '', attrs));
  appendSetCookie(res, serialize(REFRESH_COOKIE, '', attrs));
}

/**
 * When AUTH_V2_SSO is on, the v2 cookie wins over Bearer.
 * The gateway proxy replaces Authorization with the gateway JWT.
 */
export function getAccessTokenFromRequest(req) {
  if (env.authV2Sso) {
    const v2 = getCookie(req, env.authV2AccessCookie);
    if (v2) return v2;
  }
  const header = req.headers?.authorization;
  if (header?.startsWith('Bearer ')) {
    const token = header.slice(7).trim();
    if (token) return token;
  }
  return getCookie(req, ACCESS_COOKIE);
}

/** V2 refresh cookie first when AUTH_V2_SSO is on, else body, else gateway refresh cookie. */
export function getRefreshTokenFromRequest(req) {
  if (env.authV2Sso) {
    const v2 = getCookie(req, env.authV2RefreshCookie);
    if (v2) return v2;
  }
  const fromBody = req.body?.refreshToken;
  if (fromBody != null && String(fromBody).trim() !== '') {
    return String(fromBody).trim();
  }
  return getCookie(req, REFRESH_COOKIE);
}

export function setAuthCookiesIfPresent(res, data) {
  if (data?.accessToken && data?.refreshToken) {
    setAuthCookies(res, data);
  }
}

/** Sets auth cookies; strips token fields from JSON unless AUTH_RETURN_TOKENS_IN_BODY=true. */
export function sendAuthPayload(res, data) {
  setAuthCookiesIfPresent(res, data);
  if (env.authReturnTokensInBody || !data) {
    return data;
  }
  const { accessToken, refreshToken, ...rest } = data;
  return rest;
}
