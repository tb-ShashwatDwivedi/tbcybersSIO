FROM tb-cybersio-base:latest

WORKDIR /app

COPY dist/ ./dist/
RUN cd /app/dist && npm install --only=production --legacy-peer-deps

EXPOSE 9007

CMD ["node", "dist/bundle.js"]
