# DealCycle Production Backend — Lean Multi-Stage Container (Node 22 Alpine)
FROM node:22-alpine AS base
WORKDIR /app

# Install production dependencies only
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev || npm install --omit=dev

# Copy backend source
COPY . .

# Create non-root runtime user and writable storage/logs directories
RUN addgroup -S dealcycle && adduser -S dealcycle -G dealcycle \
 && mkdir -p /app/storage /app/logs \
 && chown -R dealcycle:dealcycle /app

USER dealcycle

ENV NODE_ENV=production
ENV PORT=4000
ENV HOST=0.0.0.0

EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:4000/health || exit 1

CMD ["node", "server.js"]
