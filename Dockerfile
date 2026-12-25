FROM node:24-bookworm-slim

ENV NODE_ENV=production
ENV PORT=10000
ENV FFMPEG_PATH=/usr/bin/ffmpeg
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium
# Deplexo's writable persistent volume is mounted at /data.
ENV STATE_FILE=/data/state.json
ENV WEB_APP_DATA_FILE=/data/webapp.json
WORKDIR /app

# Install system FFmpeg and full headless Chromium.
RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg ca-certificates chromium fonts-liberation \
    && rm -rf /var/lib/apt/lists/* \
    && ffmpeg -hide_banner -demuxers 2>&1 | grep -Eq '^[[:space:]]*D[[:space:]]+dash([[:space:]]|$)' \
    && ffmpeg -hide_banner -loglevel error -f lavfi -i anullsrc=r=48000:cl=stereo -t 0.1 -ac 2 -ar 48000 -f s16le - >/dev/null \
    && chromium --version

# Avoid downloading the redundant ffmpeg-static binary or running postinstall
# before application files have been copied into the image.
COPY package*.json ./
RUN npm install --omit=dev --ignore-scripts --no-audit --no-fund \
    && npm install --no-save --no-package-lock --omit=dev --ignore-scripts --no-audit --no-fund puppeteer-core@26.3.0 \
    && npm cache clean --force

COPY . .

# Build the supplied ReactBits backgrounds for the standalone web app.
# Keep React and esbuild in a temporary build directory, not production dependencies.
RUN mkdir -p /tmp/hso-background-build \
    && printf '%s' '{"private":true,"overrides":{"@modelcontextprotocol/server":"2.6.0"}}' > /tmp/hso-background-build/package.json \
    && npm install --prefix /tmp/hso-background-build --no-save --no-audit --no-fund esbuild@0.28.2 react@19.3.1 react-dom@19.3.1 vgpu@0.7.1 @vgpu/wgsl@0.7.1 html-to-image@1.11.13 \
    && NODE_PATH=/tmp/hso-background-build/node_modules /tmp/hso-background-build/node_modules/.bin/esbuild src/web/backgrounds/manager.jsx --bundle --minify --format=esm --platform=browser --target=es2022 --jsx=automatic --outdir=assets/web --entry-names=backgrounds.bundle \
    && test -s assets/web/backgrounds.bundle.js \
    && test -s assets/web/backgrounds.bundle.css \
    && NODE_PATH=/tmp/hso-background-build/node_modules node scripts/build-liquid-glass.mjs \
    && test -s assets/web/liquid-glass-webgl.js \
    && rm -rf /tmp/hso-background-build

RUN node scripts/patch-text2wav.js \
    && node --input-type=module -e "const p = await import('puppeteer-core'); if (typeof (p.default || p).launch !== 'function') throw new Error('Puppeteer Core runtime unavailable');" \
    && npm run check \
    && mkdir -p /data /var/data

EXPOSE 10000
CMD ["npm", "start"]
