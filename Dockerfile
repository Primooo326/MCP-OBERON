# ==============================================================================
# Multi-stage Dockerfile for MCP-OBERON - Node.js 24 Alpine
# ==============================================================================
FROM node:24-alpine AS builder

WORKDIR /usr/src/app

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json ./
COPY src ./src
RUN npm run build

FROM node:24-alpine AS prod-deps

WORKDIR /usr/src/app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

FROM node:24-alpine AS runner

RUN apk add --no-cache dumb-init ca-certificates tzdata

WORKDIR /usr/src/app

ENV NODE_ENV=production
ENV PORT=3001
ENV HOST=0.0.0.0
ENV TZ=America/Bogota
ENV NODE_OPTIONS=--max-old-space-size=384

COPY --chown=node:node --from=prod-deps /usr/src/app/node_modules ./node_modules
COPY --chown=node:node package.json ./
COPY --chown=node:node --from=builder /usr/src/app/build ./build

USER node

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3001) + '/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "build/index.js"]
