# Sesión 02 — Implementación con TDD (ROJO → VERDE) y verificación Docker

- **Tipo:** Implementación guiada por especificación con TDD estricto
- **Rama / ticket:** `TFGCO-17` (`feat/tfgco-17-integracion`)
- **Reglas aplicadas:** `AGENTS.md` (control git manual por el desarrollador,
  commits ROJO antes de VERDE, cero `any`, sin modificar tests para forzar verde,
  base de prueba aislada).

## Secuencia ejecutada (sanitizada)

### Bloque ROJO 1 — Precios exactos, productos admin, rangos de pedidos e históricos (`0baac80`)

1. **Usuario → Agente:** Retomar `TFGCO-17` tras la aprobación del PR #31 y
   escribir primero los tests automatizados nombrando cada `CA-n`.
2. **Agente → Usuario:** Creó 3 archivos de pruebas en rojo:
   - `tests/graphql-precios-productos-limites.test.ts` (`03-precio` CA-4/CA-5/CA-6,
     `35-panel-restante` CA-2a/CA-2b).
   - `tests/graphql-pedidos-rangos.test.ts` (`04-crear-pedido` CA-7..CA-11,
     `35-panel-restante` CA-2c).
   - `tests/graphql-compatibilidad-historica.test.ts` (`04-crear-pedido` CA-12,
     `38-compatibilidad-historica` CA-1/CA-2).
3. **Evidencia ROJO confirmada:** `npm run typecheck` en 0 errores y Vitest con
   **26 failed | 1 passed** por comportamiento ausente (`calcularPrecio` devolvía
   `2.9999999999999996`, faltaban operaciones `productosAdmin`, validaciones de
   subtotal/total, bloqueo de filas, `NUMERIC(12,2)` y servicios de migración y
   diagnóstico). Commit manual ROJO: `0baac80`.

### Bloque VERDE 1 — Implementación mínima y regresiones (`e4b973f`)

1. **Agente → Usuario:** Implementó aritmética decimal exacta en `BigInt` en
   `src/catalogo.ts`, actualizó `src/graphql/schema.graphql`, regeneró tipos con
   `npm run codegen` (0 `any`), creó `src/graphql/validacion/productos-admin.ts`,
   los resolvers CRUD de productos, bloqueo `ORDER BY id FOR SHARE` y validación
   de rangos en `src/services/pedidos-graphql.service.ts`, amplió `01-esquema.sql`
   a `NUMERIC(12, 2)`, agregó `migracion-precio-unitario.service.ts` y
   `diagnostico-compatibilidad.service.ts`, y migró `src/public/js/admin.js`.
2. **Corrección en revisión:** `npm run check:security` detectó `CMD-01` por
   `RegExp.exec(` en `src/catalogo.ts`; se reemplazó por `.match(` recuperando
   37/37 controles críticos.
3. **Evidencia VERDE:** `typecheck` 0 errores, `check:security` 37/37, **159/159**
   tests de `TFGCO-17` y frontend en verde sin modificar ningún test. Commit
   manual VERDE: `e4b973f`.

### Bloque ROJO 2 → VERDE 2 — Retiro seguro de REST y migración de suites (`b551d48` → `63a62a0` → `8537961` → `e25a1e7`)

1. **ROJO (`b551d48`):** Se inventariaron todos los consumidores de `/api/*` y se
   agregó `tests/graphql-retiro-rest.test.ts` (CA-18..CA-20), confirmando
   **29 failed | 4 passed**.
2. **VERDE (`63a62a0`):** Se eliminaron los 6 archivos `src/routes/*.routes.ts`
   retirados y `GET /api/csrf-token`, dejando únicamente `GET /api/salud` y
   `POST /api/admin/imagenes` en `admin.routes.ts`; se centralizó `fetch` en
   `src/public/js/graphql.js`; se migraron `e2e/`, `scripts/check-security.ts` y
   los helpers CSRF de 20 suites Vitest (**33/33** en `graphql-retiro-rest` y
   **325/325** en la suite GraphQL).
3. **Migración TP4 + Validación Docker aislado (`8537961`, `e25a1e7`):** Se
   migraron los 7 tests TP4 (`productos`, `pedidos`, `auth`, `reportes`,
   `seguridad*`) a `/graphql` y se corrió toda la pirámide en un stack aislado
   (`docker-compose.test.yml`, base `origen_e2e`). Se detectó y corrigió el orden
   de emisión de cookie CSRF en `tests/helpers.ts` y la copia de `docker/` en
   `Dockerfile`, logrando **6/6 suites en verde**: `typecheck`, `check:security`
   (37/37), `npm test`, `test:db` (24+53), `test:seguridad` (31+119) y `test:e2e`
   (6/6 en Chromium).
