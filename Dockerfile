FROM node:26-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /srv
COPY package*.json ./
RUN npm ci && mkdir /data && chown node:node /data
COPY . .
RUN npm run build
ENV DATA=/data HOST=0.0.0.0
USER node
CMD ["node","server.js"]
