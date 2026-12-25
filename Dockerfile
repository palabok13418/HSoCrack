FROM node:24-bookworm-slim

ENV NODE_ENV=production
ENV PORT=10000
ENV FFMPEG_PATH=/usr/bin/ffmpeg
WORKDIR /app

# Use system FFmpeg and verify DASH demuxing and PCM output at image-build time.
RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg ca-certificates unzip \
    && rm -rf /var/lib/apt/lists/* \
    && ffmpeg -hide_banner -demuxers 2>&1 | grep -Eq '^[[:space:]]*D[[:space:]]+dash([[:space:]]|$)' \
    && ffmpeg -hide_banner -loglevel error -f lavfi -i anullsrc=r=48000:cl=stereo -t 0.1 -ac 2 -ar 48000 -f s16le - >/dev/null

# Avoid downloading the redundant ffmpeg-static binary or running postinstall
# before application files have been copied into the image.
COPY package*.json ./
RUN npm install --omit=dev --ignore-scripts --no-audit --no-fund \
    && npm install --no-save --no-package-lock --omit=dev --ignore-scripts --no-audit --no-fund \
      @lightpanda/browser@2.0.5 puppeteer-core@26.3.0 \
    && npm cache clean --force

COPY . .
RUN node scripts/patch-text2wav.js \
    && node --input-type=module -e "const { CDPServer } = await import('@lightpanda/browser'); if (typeof CDPServer?.launch !== 'function') throw new Error('Lightpanda CDP runtime unavailable');" \
    && npm run check \
    && mkdir -p /var/data

EXPOSE 10000
CMD ["npm", "start"]
