/** Dev-server / preview parity with nginx VAPT headers in *.sh deploy scripts */
const DEV_CSP_MICROFRONTEND =
  "default-src 'self' 'unsafe-inline' 'unsafe-eval' data: blob:; connect-src *; script-src 'self' 'unsafe-inline' 'unsafe-eval' *; style-src 'self' 'unsafe-inline' *; img-src 'self' data: blob: *; font-src 'self' data: *; frame-ancestors 'none'";

const DEV_CSP_ROOT_CONFIG =
  "default-src * 'unsafe-inline' 'unsafe-eval' data: blob:; script-src * 'unsafe-inline' 'unsafe-eval' data: blob:; connect-src * 'unsafe-inline' data: blob:; style-src * 'unsafe-inline' data: blob:; object-src 'none'; frame-ancestors 'none'";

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
  DEV_CSP_MICROFRONTEND,
  DEV_CSP_ROOT_CONFIG,
  DEV_CSP_ROOT_CONTAINER,
  DEV_SERVER_BASE_SECURITY_HEADERS,
  devServerSecurityHeaders,
};
