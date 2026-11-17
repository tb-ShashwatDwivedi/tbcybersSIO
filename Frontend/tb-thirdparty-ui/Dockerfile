# syntax=docker/dockerfile:1.7
# tb-thirdparty-ui: webpack build -> static bundle served by nginx (alpine-slim).
# Nothing is installed or copied at container start: config is rendered by the
# official nginx entrypoint (envsubst on /etc/nginx/templates) from env vars
# that already exist in docker-compose.yaml (HOST_IP).
ARG NODE_IMAGE=node:24.5.0-bookworm-slim
ARG NGINX_IMAGE=nginx:stable-alpine-slim

# ---------------------------------------------------------------- build
FROM ${NODE_IMAGE} AS builder
WORKDIR /app
COPY package*.json ./
RUN --mount=type=cache,target=/root/.npm,sharing=locked \
    npm ci --legacy-peer-deps --no-audit --no-fund
COPY . .
# Plain webpack ignores HTTPS/SSL_* env vars (only webpack-dev-server reads them).
RUN npm run build:webpack

# ---------------------------------------------------------------- runtime
FROM ${NGINX_IMAGE} AS runtime
ARG APP_NAME=tb-thirdparty-ui
ARG APP_PORT=9005
LABEL maintainer="TechBridge" application="${APP_NAME}"
ENV TZ=Asia/Kolkata \
    APP_NAME=${APP_NAME} \
    APP_PORT=${APP_PORT}
# HOST_IP is overridden by docker-compose; "_" keeps nginx valid if it is unset.
ENV WEB_ROOT=/var/www/${APP_NAME} \
    HOST_IP=_

RUN --mount=type=cache,target=/etc/apk/cache,sharing=locked \
    apk add tzdata && \
    ln -snf "/usr/share/zoneinfo/${TZ}" /etc/localtime && \
    echo "${TZ}" > /etc/timezone && \
    rm -f /etc/nginx/conf.d/default.conf && \
    mkdir -p "${WEB_ROOT}"

COPY --link --from=builder /app/dist ${WEB_ROOT}/
COPY --link docker/app.conf.template /etc/nginx/templates/app.conf.template
COPY --link --chmod=0755 docker/40-validate.sh /docker-entrypoint.d/40-validate.sh

EXPOSE ${APP_PORT}
# Default ENTRYPOINT/CMD of the nginx image: runs /docker-entrypoint.d/*.sh, then nginx.
