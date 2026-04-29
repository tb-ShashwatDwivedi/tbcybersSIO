# syntax=docker/dockerfile:1
FROM tb-cybersio-base:latest

WORKDIR /app

# Install nginx and curl for health checks
# RUN apt-get update && apt-get install -y nginx curl sudo rsync && \
#     rm -rf /var/lib/apt/lists/*

# Copy dist files to /app
COPY dist/ ./dist/
COPY tb-thirdParty-ui.sh ./tb-thirdParty-ui.sh
# COPY certificate.pem /opt/certificate.pem
# COPY key.pem /opt/key.pem
RUN chmod +x ./tb-thirdParty-ui.sh

# Expose port
EXPOSE 9005

# Start nginx with dynamic configuration
CMD ["bash", "./tb-thirdParty-ui.sh"]
