# Publik as one container. Everything it keeps (the database and uploads)
# lives in /data: mount a volume there and it survives updates.
#
#   docker run -p 3000:3000 -v publik-data:/data \
#     -e PUBLIC_ORIGIN=https://example.com ghcr.io/publik-social/publik
#
# Then open the site: it asks for your name, handle and password.

ARG NODE_VERSION=26

FROM node:${NODE_VERSION}-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM deps AS build
COPY . .
# the build opens the database to collect page data; give it a throwaway one.
# .next/cache is the build's own cache (over 500 MB) and isn't needed to run
RUN DB_PATH=/tmp/build/publik.db npm run build \
 && npm prune --omit=dev --no-audit --no-fund \
 && rm -rf .next/cache

FROM node:${NODE_VERSION}-slim
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    DB_PATH=/data/publik.db \
    NEXT_TELEMETRY_DISABLED=1
COPY --from=build --chown=node:node /app/package.json ./
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/.next ./.next
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/next.config.ts /app/.deployment-id ./
# the console command for a forgotten password (npm run reset-password)
COPY --from=build --chown=node:node /app/scripts/reset-password.mjs ./scripts/
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node_modules/.bin/next", "start"]
