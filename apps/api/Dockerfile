# syntax=docker/dockerfile:1
# Build context is the repository root (npm workspaces share one lockfile).

FROM node:20-alpine AS base
RUN apk add --no-cache openssl
WORKDIR /app

FROM base AS deps
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/api/prisma apps/api/prisma
RUN npm ci -w @agentdesk/api

FROM deps AS build
COPY tsconfig.base.json ./
COPY apps/api apps/api
RUN npm run build -w @agentdesk/api

FROM base AS runtime
ENV NODE_ENV=production
# Dev dependencies stay: the Prisma CLI runs migrations and ts-node runs the seed on start.
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=build /app/apps/api/dist ./apps/api/dist
COPY apps/api/package.json apps/api/tsconfig.json apps/api/
COPY apps/api/prisma apps/api/prisma
COPY tsconfig.base.json ./
COPY apps/api/docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh

WORKDIR /app/apps/api
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s \
  CMD wget -qO- http://localhost:3000/api/health || exit 1
ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "dist/main.js"]
