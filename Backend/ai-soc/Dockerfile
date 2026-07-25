FROM tb-cybersio-base:latest

WORKDIR /app

COPY dist/ ./dist/

EXPOSE 9010

CMD ["node", "dist/bundle.js"]
