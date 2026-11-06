/**
 * Reflect only explicit origins. credentials:true with a reflected wildcard is the CORS finding.
 */
function parseAllowedOrigins(envValue) {
  const parsed = String(envValue || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin && origin !== '*');
  if (parsed.length) return parsed;
  return ['http://localhost:3000', 'http://localhost:3001', 'http://localhost:3002'];
}

function createCorsOptions(allowedOrigins, extra = {}) {
  return {
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD'],
    ...extra,
  };
}

module.exports = {
  parseAllowedOrigins,
  createCorsOptions,
};
