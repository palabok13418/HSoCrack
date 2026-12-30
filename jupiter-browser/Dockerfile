FROM node:24-bookworm-slim

ENV NODE_ENV=production
ENV PORT=10000
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends chromium ca-certificates fonts-liberation \
    && rm -rf /var/lib/apt/lists/* \
    && chromium --version

RUN printf '%s' '{"private":true,"type":"module"}' > package.json \
    && npm install --prefix /opt/jupiter-runtime --no-save --no-package-lock --no-audit --no-fund puppeteer-core@26.3.0 \
    && ln -s /opt/jupiter-runtime/node_modules /app/node_modules \
    && npm cache clean --force

COPY jupiter-browser/server.js ./jupiter-browser/server.js
COPY src/web/jupiter-browser.js ./src/web/jupiter-browser.js

EXPOSE 10000
CMD ["node", "jupiter-browser/server.js"]
