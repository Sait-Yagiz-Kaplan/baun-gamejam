FROM node:24-bookworm-slim AS build
WORKDIR /srv
RUN npm install -g pnpm@10.34.10
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/domain/package.json ./packages/domain/
RUN pnpm install --frozen-lockfile
COPY . .
ARG GAME_ORIGIN=http://localhost:3079
ENV GAME_ORIGIN=$GAME_ORIGIN NEXT_TELEMETRY_DISABLED=1
RUN pnpm build && pnpm --filter baun-gamejam --prod deploy --legacy /runtime

FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends fonts-dejavu-core clamdscan ca-certificates && rm -rf /var/lib/apt/lists/* && mkdir -p /etc/clamav && printf 'TCPSocket 3310\nTCPAddr scanner\n' > /etc/clamav/clamd.conf
WORKDIR /srv
COPY --from=build --chown=node:node /runtime/node_modules ./node_modules
COPY --from=build --chown=node:node /srv/.next ./.next
COPY --from=build /srv/public ./public
COPY --from=build /srv/packages ./packages
COPY --from=build /srv/scripts ./scripts
COPY --from=build /srv/db ./db
COPY package.json next.config.mjs ./
ENV NODE_ENV=production CONTAINER=1 NEXT_TELEMETRY_DISABLED=1
USER node
CMD ["node","node_modules/next/dist/bin/next","start","-H","0.0.0.0","-p","3077"]
