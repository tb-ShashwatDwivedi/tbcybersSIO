/** Dev-server parity with nginx VAPT headers in root-config deploy scripts */
const DEV_CSP_ROOT_CONFIG =
  "default-src * 'unsafe-inline' 'unsafe-eval' data: blob:; script-src * 'unsafe-inline' 'unsafe-eval' data: blob:; connect-src * 'unsafe-inline' data: blob:; style-src * 'unsafe-inline' data: blob:; object-src 'none'; frame-ancestors 'none'";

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
  DEV_CSP_ROOT_CONFIG,
  devServerSecurityHeaders,
};
