FROM node:22-alpine

COPY index.js /app/index.js

WORKDIR /app/

RUN npm install --no-audit --no-fund okx-api https-proxy-agent

ENTRYPOINT [ "node", "index.js" ]
