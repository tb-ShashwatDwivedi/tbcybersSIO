FROM tb-cybersio-base:latest

# Set working directory
WORKDIR /app

# Copy the dist directory containing bundle files
COPY dist/ ./dist/
CMD ["cd /app/dist && npm install --only=production --legacy-peer-deps"]
# COPY certificate.pem /opt/certificate.pem
# COPY key.pem /opt/key.pem
COPY dist/config/ ./config/
# Expose the port
EXPOSE 8086

# Run the application from dist directory
CMD ["bash", "-c", "pm2 start --name=dist-rbac \"node dist/bundle.js\" && tail -f /dev/null"]
