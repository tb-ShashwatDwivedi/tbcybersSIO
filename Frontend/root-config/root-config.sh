# #!/bin/bash

# # Exit on error
# set -e

# APP_NAME="root-config"
# APP_PORT=9000
# # Deploy to a web-accessible location for nginx (avoid /root permissions issues)
# BUILD_DIR="$(pwd)/dist"
# WEB_ROOT="/var/www/${APP_NAME}"

# # TLS certificate locations
# CERT_PATH="/opt/certificate.pem"
# KEY_PATH="/opt/key.pem"

# # Ensure TLS certs exist and are readable
# if [ ! -f "$CERT_PATH" ] || [ ! -f "$KEY_PATH" ]; then
#   echo "❌ TLS certificate files not found. Expected:"
#   echo "   - cert: $CERT_PATH"
#   echo "   - key : $KEY_PATH"
#   echo "   Ensure these files exist and are readable by Nginx, then retry."
#   exit 1
# fi

# if [ ! -d "$BUILD_DIR" ]; then
#   echo "❌ dist folder not found at $BUILD_DIR. Build the project before running this script."
#   exit 1
# fi

# NGINX_SITE="/etc/nginx/conf.d/${APP_NAME}.conf"

# echo "📝 Writing Nginx site config to $NGINX_SITE"
# bash -c "cat > $NGINX_SITE" <<EOF
# server {
#     listen ${APP_PORT} ssl;
#     server_name ${HOST_IP};

#     ssl_certificate     ${CERT_PATH};
#     ssl_certificate_key ${KEY_PATH};

#     root ${WEB_ROOT};
#     index index.html;

#     # Load standard MIME types
#     include /etc/nginx/mime.types;
#     default_type application/octet-stream;

#     # Fix/add MIME types
#     types {
#         text/javascript mjs;
#     }

#     # Allow large assets
#     client_max_body_size 50m;

#     # Hide Nginx version (VAPT Point 13)
#     server_tokens off;

#     # CORS headers (adjust as needed)
#     add_header 'Access-Control-Allow-Origin' '*' always;
#     add_header 'Access-Control-Allow-Methods' 'GET, POST, PUT, DELETE, PATCH, OPTIONS' always;
#     add_header 'Access-Control-Allow-Headers' 'X-Requested-With, Content-Type, Authorization' always;

#     # ---- Security headers (VAPT remediation) ----

#     # VAPT Point 16: HSTS
#     add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;

#     # VAPT Point 17: Prevent MIME sniffing
#     add_header X-Content-Type-Options "nosniff" always;

#     # VAPT Point 18: Prevent clickjacking
#     add_header X-Frame-Options "SAMEORIGIN" always;

#     # VAPT Point 19: Referrer policy
#     add_header Referrer-Policy "strict-origin-when-cross-origin" always;

#     # VAPT Point 12: Hardened Content-Security-Policy
#     # NOTE: Replace <api-gateway> below with the real API gateway host/IP and port.
#     add_header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' https://cybersio.tech-bridge.biz:9007; object-src 'none'; base-uri 'self'; frame-ancestors 'self';" always;

#     location / {
#         try_files \$uri /index.html;
#     }

#     # Cache static assets (must exist, no SPA fallback!)
#     location ~* \.(?:js|mjs|css|png|jpg|jpeg|gif|svg|ico|woff2?)$ {
#         expires 7d;
#         access_log off;
#         try_files \$uri =404;
#     }

#     # Health check
#     location = /healthz { return 200 'ok'; add_header Content-Type text/plain; }
# }
# EOF

# echo "📁 Preparing web root at ${WEB_ROOT}"
# mkdir -p "${WEB_ROOT}"
# echo "📦 Syncing build artifacts from ${BUILD_DIR} -> ${WEB_ROOT}"
# rsync -a --delete "${BUILD_DIR}/" "${WEB_ROOT}/"
# echo "🔐 Setting permissions for nginx"
# chown -R www-data:www-data "${WEB_ROOT}"
# find "${WEB_ROOT}" -type d -exec chmod 755 {} +
# find "${WEB_ROOT}" -type f -exec chmod 644 {} +

# rm -f /etc/nginx/conf.d/default.conf

# echo "🔎 Testing Nginx configuration"
# nginx -t

# echo "🚀 Starting Nginx to serve ${APP_NAME} at https://${HOST_IP}:${APP_PORT}"
# nginx -g "daemon off;"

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
# - https://192.168.0.23:* covers all micro-frontend ports (5002, 8070-8093, 9000, 9005, ...)
# CSP="default-src 'self'; script-src 'self' 'unsafe-inline' blob: http://192.168.0.183:555 http://192.168.0.184:555 https://192.168.0.23:*; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' https://cybersio.tech-bridge.biz:9007 http://192.168.0.183:555 http://192.168.0.184:555 https://192.168.0.23:*; worker-src 'self' blob:; frame-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'self';"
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

echo "📝 Writing Nginx site config to $NGINX_SITE"
bash -c "cat > $NGINX_SITE" <<EOF
server {
    listen ${APP_PORT} ssl;
    server_name ${HOST_IP};

    ssl_certificate     ${CERT_PATH};
    ssl_certificate_key ${KEY_PATH};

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

    # CORS headers (adjust as needed)
    add_header 'Access-Control-Allow-Origin' '*' always;
    add_header 'Access-Control-Allow-Methods' 'GET, POST, PUT, DELETE, PATCH, OPTIONS' always;
    add_header 'Access-Control-Allow-Headers' 'X-Requested-With, Content-Type, Authorization' always;

    # ---- Security headers (VAPT remediation) ----

    # VAPT Point 16: HSTS
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;

    # VAPT Point 17: Prevent MIME sniffing
    add_header X-Content-Type-Options "nosniff" always;

    # VAPT Point 18: Prevent clickjacking
    add_header X-Frame-Options "SAMEORIGIN" always;

    # VAPT Point 19: Referrer policy
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;

    # VAPT Point 12: Content-Security-Policy (relaxed for inline import map + micro-frontends)
    add_header Content-Security-Policy "${CSP}" always;

    location / {
        try_files \$uri /index.html;
    }

    # Cache static assets (must exist, no SPA fallback!)
    location ~* \.(?:js|mjs|css|png|jpg|jpeg|gif|svg|ico|woff2?)$ {
        expires 7d;
        access_log off;
        try_files \$uri =404;
    }

    # Health check
    location = /healthz { return 200 'ok'; add_header Content-Type text/plain; }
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