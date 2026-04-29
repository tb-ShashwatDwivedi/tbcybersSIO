# syntax=docker/dockerfile:1
FROM tb-cybersio-base:latest

WORKDIR /app

# Install nginx and curl for health checks
# RUN apt-get update && apt-get install -y nginx curl sudo rsync && \
#     rm -rf /var/lib/apt/lists/*

# Copy dist files to /app
COPY dist/ ./dist/
COPY tb-rbac.sh ./tb-rbac.sh
# COPY certificate.pem /opt/certificate.pem
# COPY key.pem /opt/key.pem
RUN chmod +x ./tb-rbac.sh

# Expose port
EXPOSE 9003

# Start nginx with dynamic configuration
CMD ["bash", "./tb-rbac.sh"]
