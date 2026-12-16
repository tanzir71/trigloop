# syntax=docker/dockerfile:1
FROM node:24-bookworm-slim AS build
WORKDIR /srv/trigloop
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ ca-certificates && rm -rf /var/lib/apt/lists/*
RUN npm install --global pnpm@10.33.2
COPY . .
RUN pnpm install --frozen-lockfile && pnpm build

FROM node:24-bookworm-slim
WORKDIR /srv/trigloop
ENV NODE_ENV=production DATA_DIR=/data DATABASE_URL=/data/trigloop.sqlite
COPY --from=build /srv/trigloop/ ./
RUN mkdir -p /data && chown -R node:node /data integrations
USER node
VOLUME ["/data"]
EXPOSE 4000
CMD ["node", "scripts/start.mjs"]

