# Stage 1: build the React app into static files.
FROM node:24-alpine AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./
RUN npm run build

# Stage 2: the server (no npm dependencies: node:http and node:sqlite).
FROM node:24-alpine
ENV NODE_ENV=production \
    PORT=8100 \
    DATA_DIR=/data \
    STATIC_DIR=/app/public
WORKDIR /app
COPY server/ ./server/
COPY --from=web /web/dist ./public
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 8100
HEALTHCHECK --interval=60s --timeout=5s --start-period=10s \
    CMD wget -qO /dev/null http://127.0.0.1:8100/health || exit 1
CMD ["node", "server/index.mjs"]
