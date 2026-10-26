/** Dev-server parity with nginx VAPT headers in root-container deploy scripts */
const DEV_CSP_ROOT_CONTAINER =
  "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' *; style-src 'self' 'unsafe-inline' *; img-src 'self' data: *; font-src 'self' *; connect-src *; frame-src *; object-src 'none'; frame-ancestors 'none'";

const DEV_SERVER_BASE_SECURITY_HEADERS = {
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

function devServerSecurityHeaders(csp) {
  return {
    ...DEV_SERVER_BASE_SECURITY_HEADERS,
    'Content-Security-Policy': csp,
  };
}

module.exports = {
  DEV_CSP_ROOT_CONTAINER,
  devServerSecurityHeaders,
};
