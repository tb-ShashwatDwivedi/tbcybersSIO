/**
 * Shared ALLOWED_ORIGINS parsing and CORS options (credentials + explicit allowlist).
 */

const parseAllowedOrigins = (envValue) => {
  const parsed = String(envValue || '')
    .split(',')
    .map((o) => o.trim())
    .filter((o) => o && o !== '*');
  if (parsed.length) return parsed;
  return ['http://localhost:3000', 'http://localhost:3001', 'http://localhost:3002'];
};

const requestOrigin = (req) => {
  const rawOrigin = req?.headers?.origin;
  if (rawOrigin && String(rawOrigin).trim()) {
    return String(rawOrigin).trim();
  }
  const referer = req?.headers?.referer;
  if (referer) {
    try {
      return new URL(String(referer)).origin;
    } catch (_) {
      return null;
    }
  }
  return null;
};

const isAllowedBrowserOrigin = (origin, allowedOrigins) =>
  Boolean(origin && allowedOrigins.includes(origin));

const createCorsOptions = (allowedOrigins, logger) => ({
  origin(origin, callback) {
    // No Origin: same-origin navigation, curl, server-side — not a browser CORS read.
    if (!origin) {
      callback(null, true);
      return;
    }
    if (allowedOrigins.includes(origin)) {
      callback(null, true);
      return;
    }
    if (logger?.warn) {
      logger.warn('CORS blocked origin', { origin });
    }
    callback(null, false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH', 'HEAD','QUERY'],
});

module.exports = {
  parseAllowedOrigins,
  requestOrigin,
  isAllowedBrowserOrigin,
  createCorsOptions,
};
