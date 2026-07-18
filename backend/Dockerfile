# ---- Etapa de dependencias ----
FROM node:20-alpine AS deps
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund

# ---- Etapa final (imagen mínima de producción) ----
FROM node:20-alpine AS runtime
WORKDIR /app

# Usuario no privilegiado: nunca correr la app como root dentro del contenedor
RUN addgroup -S reporta && adduser -S reporta -G reporta

COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY src ./src

ENV NODE_ENV=production \
    PORT=3000

USER reporta

EXPOSE 3000

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "require('http').get('http://127.0.0.1:3000/api/health', r => process.exit(r.statusCode===200?0:1)).on('error', () => process.exit(1))"

CMD ["node", "src/index.js"]
