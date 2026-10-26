# syntax=docker/dockerfile:1.7

FROM node:24.5.0-bookworm-slim AS builder
WORKDIR /app
ENV TZ=Asia/Kolkata
ENV DEBIAN_FRONTEND=noninteractive

COPY system-packages.txt /tmp/
RUN --mount=type=cache,target=/var/cache/apt,sharing=locked \
    --mount=type=cache,target=/var/lib/apt,sharing=locked \
    apt-get update && \
    xargs -a /tmp/system-packages.txt apt-get install -y --no-install-recommends && \
    ln -snf /usr/share/zoneinfo/$TZ /etc/localtime && \
    echo $TZ > /etc/timezone && \
    rm -rf /tmp/*

COPY package*.json ./
RUN --mount=type=cache,target=/root/.npm,sharing=locked \
    npm ci --legacy-peer-deps --no-audit --no-fund

COPY . .

# TODO(test): tb-rbac-backend uses jest 25 (EOL). Upgrade to 29 before adding
# `npm run coverage` here. See INFRA-XXX.
# NOTE: The old Jenkinsfile ran an extra `npm install copy-webpack-plugin \
#       webpack-node-externals babel-loader @babel/core @babel/preset-env`.
#       All five are already in package.json, so that step is gone.
RUN NODE_OPTIONS="--max-old-space-size=1536" \
    npm run build

FROM node:24.5.0-bookworm-slim AS production
WORKDIR /app
ENV TZ=Asia/Kolkata
ENV DEBIAN_FRONTEND=noninteractive

COPY system-packages-runtime.txt /tmp/
RUN --mount=type=cache,target=/var/cache/apt,sharing=locked \
    --mount=type=cache,target=/var/lib/apt,sharing=locked \
    apt-get update && \
    xargs -a /tmp/system-packages-runtime.txt apt-get install -y --no-install-recommends && \
    ln -snf /usr/share/zoneinfo/$TZ /etc/localtime && \
    echo $TZ > /etc/timezone && \
    rm -rf /tmp/*

COPY package*.json ./
RUN --mount=type=cache,target=/root/.npm,sharing=locked \
    npm ci --omit=dev --legacy-peer-deps --no-audit --no-fund

COPY --from=builder /app/dist ./dist/

EXPOSE 9006
CMD ["node", "dist/bundle.js"]
