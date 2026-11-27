# syntax=docker/dockerfile:1.7

# ============================================================
# Stage 1: builder — Node + webpack
# ============================================================
FROM node:24.5.0-bookworm-slim AS builder

WORKDIR /app

# Layer cache: deps first
COPY package*.json ./
RUN --mount=type=cache,target=/root/.npm,sharing=locked \
    npm ci --legacy-peer-deps --no-audit --no-fund

# Source
COPY . .

# Plain webpack ignores the HTTPS/SSL_CRT_FILE/SSL_KEY_FILE env vars in this
# script — those are only read by webpack-dev-server.
RUN npm run build:webpack

# ============================================================
# Stage 2: runtime — nginx
# ============================================================
FROM nginx:latest

LABEL maintainer="TechBridge"
LABEL application="root-config"

ENV TZ=Asia/Kolkata \
    DEBIAN_FRONTEND=noninteractive \
    APP_NAME=root-config \
    APP_PORT=9000 \
    WEB_ROOT=/var/www/root-config

RUN --mount=type=cache,target=/var/cache/apt,sharing=locked \
    --mount=type=cache,target=/var/lib/apt,sharing=locked \
    rm -f /etc/apt/apt.conf.d/docker-clean && \
    apt-get update && \
    apt-get install -y --no-install-recommends \
        rsync bash curl tzdata && \
    ln -snf /usr/share/zoneinfo/$TZ /etc/localtime && \
    echo $TZ > /etc/timezone

RUN mkdir -p \
        /etc/nginx/sites-available \
        /etc/nginx/sites-enabled \
        /var/www/root-config \
        /run/nginx \
        /var/log/nginx

WORKDIR /app

# Freshly built assets from the builder — never from the host
COPY --from=builder /app/dist ./dist/

COPY root-config.sh /usr/local/bin/root-config.sh
RUN chmod +x /usr/local/bin/root-config.sh

EXPOSE 9000
ENTRYPOINT ["/usr/local/bin/root-config.sh"]
