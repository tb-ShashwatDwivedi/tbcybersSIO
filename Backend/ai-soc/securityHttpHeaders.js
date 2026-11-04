/** VAPT-aligned headers for JSON/API and proxied responses */
const PLAIN_SECURITY_HEADERS = {
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Content-Security-Policy': "frame-ancestors 'none'",
};

function applySecurityHttpHeaders(res) {
  for (const [name, value] of Object.entries(PLAIN_SECURITY_HEADERS)) {
    if (!res.getHeader(name)) {
      res.setHeader(name, value);
    }
  }
}

/** Upstream proxied responses may omit headers; merge without overwriting upstream values */
function applySecurityHttpHeadersToProxy(proxyRes) {
  for (const [name, value] of Object.entries(PLAIN_SECURITY_HEADERS)) {
    const key = name.toLowerCase();
    if (!proxyRes.headers[key]) {
      proxyRes.headers[key] = value;
    }
  }
}

function securityHeadersMiddleware(req, res, next) {
  applySecurityHttpHeaders(res);
  next();
}

function getHelmetOptions(helmet) {
  return {
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: helmet.contentSecurityPolicy.dangerouslyDisableDefaultSrc,
        frameAncestors: ["'none'"],
      },
    },
    crossOriginEmbedderPolicy: false,
    frameguard: { action: 'deny' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    strictTransportSecurity: {
      maxAge: 31536000,
      includeSubDomains: true,
    },
  };
}

function createHelmetMiddleware(helmet) {
  return helmet(getHelmetOptions(helmet));
}

module.exports = {
  PLAIN_SECURITY_HEADERS,
  applySecurityHttpHeaders,
  applySecurityHttpHeadersToProxy,
  securityHeadersMiddleware,
  createHelmetMiddleware,
};
