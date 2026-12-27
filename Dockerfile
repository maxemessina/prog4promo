# =============================================================================
# Imagen de la aplicación Cafetería Origen
# =============================================================================

FROM node:22-alpine

# Instalar dependencias necesarias para Playwright/Navegadores
RUN apk add --no-cache \
    udev \
    chromium \
    nss \
    freetype \
    harfbuzz \
    ca-certificates \
    ttf-freefont

ENV PLAYWRIGHT_BROWSERS_PATH=/app/ms-playwright
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
ENV PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium-browser

LABEL org.opencontainers.image.title="Cafetería Origen" \
      org.opencontainers.image.description="Sitio web + API para el práctico de Ciberseguridad"

WORKDIR /app

COPY package.json package-lock.json tsconfig.json codegen.yml playwright.config.ts vite.config.ts vitest.config.ts ./
RUN npm ci --engine-strict --no-audit --no-fund

COPY src ./src
COPY scripts ./scripts
COPY tests ./tests
COPY e2e ./e2e
COPY frontend ./frontend
COPY openspec ./openspec
COPY docker ./docker

COPY docker-compose.yml Dockerfile ./

RUN mkdir -p /app/uploads /app/test-results \
    && chown -R node:node /app/uploads /app/test-results

RUN mkdir -p /tmp/playwright-test-results \
    && chown -R node:node /tmp/playwright-test-results    

USER node

EXPOSE 3000

HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:3000/api/salud || exit 1

CMD ["node", "--import", "tsx", "src/server.ts"]
