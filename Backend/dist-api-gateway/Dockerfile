FROM tb-cybersio-base:latest

WORKDIR /app

COPY dist/ ./dist/
RUN cd /app/dist && npm install --only=production --legacy-peer-deps

EXPOSE 9007

CMD ["bash", "-c", "pm2 start --name=dist-api-gateway \"node dist/bundle.js\" && tail -f /dev/null"]
