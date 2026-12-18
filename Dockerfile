FROM node:22-bookworm-slim

ENV NODE_ENV=production
ENV FFMPEG_PATH=/usr/bin/ffmpeg
WORKDIR /app

# ffmpeg-static is bundled through npm; spoken replies use bundled JavaScript/WebAssembly TTS.
RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg ca-certificates unzip \
  && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm install --omit=dev
COPY . .
RUN npm run activity:build && mkdir -p data
CMD ["npm", "start"]
