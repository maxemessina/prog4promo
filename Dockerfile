# =============================================================================
# Imagen de la aplicación Cafetería Origen
# =============================================================================

FROM node:22-alpine

LABEL org.opencontainers.image.title="Cafetería Origen" \
      org.opencontainers.image.description="Sitio web + API para el práctico de Ciberseguridad"

WORKDIR /app

COPY package.json package-lock.json tsconfig.json codegen.yml ./
RUN npm ci --engine-strict --no-audit --no-fund

COPY src ./src
COPY scripts ./scripts
COPY tests ./tests
COPY openspec ./openspec

COPY docker-compose.yml Dockerfile ./

RUN mkdir -p /app/uploads \
    && chown -R node:node /app/uploads

USER node

EXPOSE 3000

HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:3000/api/salud || exit 1

CMD ["node", "--import", "tsx", "src/server.ts"]
