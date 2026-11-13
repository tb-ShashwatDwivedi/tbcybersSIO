#!/bin/bash

# Exit on error
set -e

APP_NAME="root-config"
APP_PORT=9000
# Deploy to a web-accessible location for nginx (avoid /root permissions issues)
BUILD_DIR="$(pwd)/dist"
WEB_ROOT="/var/www/${APP_NAME}"

# Host IP used for server_name (override with: HOST_IP=1.2.3.4 ./deploy.sh)
HOST_IP="${HOST_IP:-$(hostname -I | awk '{print $1}')}"

# TLS certificate locations
CERT_PATH="/opt/certificate.pem"
KEY_PATH="/opt/key.pem"

# Content-Security-Policy (single policy, edit here)
# - 'unsafe-inline' in script-src allows the inline import map / es-module-shims script
# - blob: allows es-module-shims to load rewritten modules
# - https: http: allow micro-frontends on arbitrary ports/hosts
CSP="default-src 'self'; script-src 'self' 'unsafe-inline' blob: https: http:; style-src 'self' 'unsafe-inline' https: http:; img-src 'self' data: blob: https: http:; font-src 'self' data: https: http:; connect-src 'self' https: http: wss: ws:; worker-src 'self' blob:; frame-src 'self' https: http:; object-src 'none'; base-uri 'self'; frame-ancestors 'self';"

# Ensure TLS certs exist and are readable
if [ ! -f "$CERT_PATH" ] || [ ! -f "$KEY_PATH" ]; then
  echo "❌ TLS certificate files not found. Expected:"
  echo "   - cert: $CERT_PATH"
  echo "   - key : $KEY_PATH"
  echo "   Ensure these files exist and are readable by Nginx, then retry."
  exit 1
fi

if [ ! -d "$BUILD_DIR" ]; then
  echo "❌ dist folder not found at $BUILD_DIR. Build the project before running this script."
  exit 1
fi

NGINX_SITE="/etc/nginx/conf.d/${APP_NAME}.conf"
SNIPPET_DIR="/etc/nginx/snippets"
SEC_HEADERS_SNIPPET="${SNIPPET_DIR}/${APP_NAME}-security-headers.conf"

# ------------------------------------------------------------------
# Reusable security-headers snippet
# Satisfies:
#   P-058669  UNMS NR — Security headers across SIEM and dashboards
#   P-058658  UNMS NR — Security headers across CyberSIO and tools
#
# Applied once at the `server` block level. All child locations
# inherit these, PROVIDED the child location does not declare its
# own `add_header` (see warning in the site config below).
# ------------------------------------------------------------------
mkdir -p "${SNIPPET_DIR}"
echo "📝 Writing reusable security headers snippet to ${SEC_HEADERS_SNIPPET}"
cat > "${SEC_HEADERS_SNIPPET}" <<EOF
# ============================================================
# HTTP Security Headers — required by VAPT (P-058669, P-058658)
# The 'always' parameter ensures headers are also emitted on
# 4xx / 5xx responses, not only on 2xx responses.
# ============================================================

# VAPT: Strict-Transport-Security (HSTS)
add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;

# VAPT: X-Content-Type-Options — prevent MIME sniffing
add_header X-Content-Type-Options "nosniff" always;

# VAPT: X-Frame-Options — anti-clickjacking
add_header X-Frame-Options "SAMEORIGIN" always;

# VAPT: Referrer-Policy — control referrer leakage
add_header Referrer-Policy "strict-origin-when-cross-origin" always;

# VAPT: Content-Security-Policy — mitigate XSS / content injection
add_header Content-Security-Policy "${CSP}" always;

# ---- CORS (kept from original script) ----
add_header 'Access-Control-Allow-Origin' '*' always;
add_header 'Access-Control-Allow-Methods' 'GET, POST, PUT, DELETE, PATCH, OPTIONS' always;
add_header 'Access-Control-Allow-Headers' 'X-Requested-With, Content-Type, Authorization' always;
EOF

echo "📝 Writing Nginx site config to $NGINX_SITE"
cat > "$NGINX_SITE" <<EOF
server {
    listen ${APP_PORT} ssl;
    server_name ${HOST_IP};

    ssl_certificate     ${CERT_PATH};
    ssl_certificate_key ${KEY_PATH};

    # VAPT: disable legacy TLS and weak ciphers (TLS 1.3 suites use OpenSSL defaults)
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_prefer_server_ciphers off;
    ssl_ciphers ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384:ECDHE-ECDSA-CHACHA20-POLY1305:ECDHE-RSA-CHACHA20-POLY1305;

    root ${WEB_ROOT};
    index index.html;

    # Load standard MIME types
    include /etc/nginx/mime.types;
    default_type application/octet-stream;

    # Fix/add MIME types
    types {
        text/javascript mjs;
    }

    # Allow large assets
    client_max_body_size 50m;

    # Hide Nginx version (VAPT Point 13)
    server_tokens off;

    # ------------------------------------------------------------------
    # SECURITY HEADERS
    # Included ONCE at the server level so that every response served by
    # this vhost — the SPA index.html, login page, authenticated pages,
    # /va{tool}/dashboard routes, micro-frontend bundles (e.g. tb-va-ui.js),
    # API-like endpoints, and even 4xx/5xx error responses — carries the
    # full set of headers required by P-058669 / P-058658.
    #
    # ⚠️  IMPORTANT — DO NOT add \`add_header\` inside any \`location\`
    #     block below. In Nginx, if a location declares its own
    #     add_header, it drops ALL add_header directives inherited from
    #     this server block. If you ever need extra headers in a
    #     location, include this same snippet again inside that location.
    # ------------------------------------------------------------------
    include ${SEC_HEADERS_SNIPPET};

    location / {
        try_files \$uri /index.html;
    }

    # Cache static assets (must exist, no SPA fallback!)
    # NOTE: this location intentionally has no add_header of its own so
    # it inherits the security headers from the server block above.
    location ~* \.(?:js|mjs|css|png|jpg|jpeg|gif|svg|ico|woff2?)$ {
        expires 7d;
        access_log off;
        try_files \$uri =404;
    }

    # Health check.
    # NOTE: uses \`default_type\` instead of \`add_header Content-Type\`,
    # because the latter would drop all inherited security headers from
    # this location's responses (Nginx add_header inheritance rule).
    location = /healthz {
        default_type text/plain;
        return 200 'ok';
    }
}
EOF

echo "📁 Preparing web root at ${WEB_ROOT}"
mkdir -p "${WEB_ROOT}"
echo "📦 Syncing build artifacts from ${BUILD_DIR} -> ${WEB_ROOT}"
rsync -a --delete "${BUILD_DIR}/" "${WEB_ROOT}/"
echo "🔐 Setting permissions for nginx"
chown -R www-data:www-data "${WEB_ROOT}"
find "${WEB_ROOT}" -type d -exec chmod 755 {} +
find "${WEB_ROOT}" -type f -exec chmod 644 {} +

rm -f /etc/nginx/conf.d/default.conf

echo "🔎 Testing Nginx configuration"
nginx -t

echo "🚀 Starting Nginx to serve ${APP_NAME} at https://${HOST_IP}:${APP_PORT}"
nginx -g "daemon off;"
