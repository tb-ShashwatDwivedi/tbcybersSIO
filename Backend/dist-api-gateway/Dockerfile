# syntax=docker/dockerfile:1.7
# dist-api-gateway: webpack bundle + production node_modules.
# Production deps come from "npm prune --omit=dev" on the exact tree that was built,
# so there is no second "npm ci" (no second download, no drift between build and runtime).
ARG NODE_IMAGE=node:24.5.0-bookworm-slim

# ---------------------------------------------------------------- build
FROM ${NODE_IMAGE} AS builder
WORKDIR /app
ENV TZ=Asia/Kolkata
ARG DEBIAN_FRONTEND=noninteractive

COPY system-packages.txt /tmp/
# docker-clean deletes downloaded .debs after every install, which makes the apt cache mount useless.
RUN --mount=type=cache,target=/var/cache/apt,sharing=locked \
    --mount=type=cache,target=/var/lib/apt,sharing=locked \
    rm -f /etc/apt/apt.conf.d/docker-clean && \
    echo 'Binary::apt::APT::Keep-Downloaded-Packages "true";' > /etc/apt/apt.conf.d/keep-cache && \
    apt-get update && \
    xargs -a /tmp/system-packages.txt apt-get install -y --no-install-recommends && \
    ln -snf /usr/share/zoneinfo/$TZ /etc/localtime && \
    echo $TZ > /etc/timezone && \
    rm -rf /tmp/*

COPY package*.json ./
RUN --mount=type=cache,target=/root/.npm,sharing=locked \
    npm ci --legacy-peer-deps --no-audit --no-fund

COPY . .
RUN NODE_OPTIONS="--max-old-space-size=1536" npm run build && \
    npm prune --omit=dev --legacy-peer-deps --no-audit --no-fund

# ---------------------------------------------------------------- runtime
FROM ${NODE_IMAGE} AS production
WORKDIR /app
ENV TZ=Asia/Kolkata
ARG DEBIAN_FRONTEND=noninteractive

COPY system-packages-runtime.txt /tmp/
RUN --mount=type=cache,target=/var/cache/apt,sharing=locked \
    --mount=type=cache,target=/var/lib/apt,sharing=locked \
    rm -f /etc/apt/apt.conf.d/docker-clean && \
    echo 'Binary::apt::APT::Keep-Downloaded-Packages "true";' > /etc/apt/apt.conf.d/keep-cache && \
    apt-get update && \
    xargs -a /tmp/system-packages-runtime.txt apt-get install -y --no-install-recommends && \
    ln -snf /usr/share/zoneinfo/$TZ /etc/localtime && \
    echo $TZ > /etc/timezone && \
    rm -rf /tmp/*

COPY --link --from=builder /app/node_modules ./node_modules
COPY --link --from=builder /app/package.json ./package.json
COPY --link --from=builder /app/dist ./dist/
COPY --link --from=builder /app/dist/fonts ./fonts/
EXPOSE 9007
CMD ["node", "dist/bundle.js"]
