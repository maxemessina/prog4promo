# Bitácora de Uso de IA

Este documento registra con mirada crítica intervenciones reales con agentes de
IA durante la migración a GraphQL, siguiendo SDD (`OpenSpec`) y TDD (rojo antes
de verde). Los enlaces y commits permiten auditar cada hallazgo; las sesiones
exportadas complementarias se encuentran en [`docs/sesiones/`](docs/sesiones/).

## Entradas verificables

### 1. Profundidad GraphQL (falla 27)

- **Pedido:** implementar el límite máximo de profundidad (6 niveles) con ciclo
  rojo → verde.
- **Respuesta:** el agente escribió una prueba para consultas profundamente
  anidadas y luego la regla `limitarProfundidad`.
- **Qué estaba mal o incompleto:** sin cubrir fragmentos nombrados e inline, una
  consulta podía superar la profundidad efectiva escondiendo la anidación en un
  fragmento; además había riesgo de ciclos si no se llevaba registro de visitados.
- **Cómo se detectó:** revisión de casos borde contra la spec 27 y pruebas
  dedicadas con fragmentos.
- **Corrección y evidencia:** `dc3c567` incorpora la prueba roja y `9b797c3` la
  implementación con recorrido de fragmentos y pruebas de bordes en
  `tests/graphql-profundidad.test.ts` y `tests/graphql-profundidad-bordes.test.ts`.

### 2. Batching HTTP (falla 29)

- **Pedido:** bloquear lotes HTTP de operaciones sin romper operaciones
  individuales ni dejar ejecutarse resolvers.
- **Respuesta:** el agente configuró el rechazo de lotes y preparó las pruebas
  HTTP de integración.
- **Qué estaba mal o incompleto:** rechazar un arreglo sin verificar que los
  resolvers no se invocan y sin devolver un formato de error controlado dejaba
  huecos en el contrato de respuesta.
- **Cómo se detectó:** revisión del contrato de errores de la spec 29 y pruebas
  HTTP diferenciando arreglos de objetos individuales.
- **Corrección y evidencia:** `8853434` agrega las pruebas y `88908f0` añade la
  guarda temprana `Array.isArray(req.body)` en `src/graphql/endpoint.ts` y
  `allowBatchedHttpRequests: false`, cubierto por `tests/graphql-batching-http.test.ts`.

### 3. Revisión crítica del TDD en reseñas

- **Pedido:** auditar el TDD del PR de sesión y reseñas sin inventar historia.
- **Respuesta:** el agente inicialmente había presentado una falla forzada sobre
  código ya existente en `dev`.
- **Qué estaba mal o era incorrecto:** modificar una expectativa para fabricar un
  rojo artificial viola las reglas de TDD (`AGENTS.md`) y no demuestra el orden
  real spec → rojo → verde.
- **Cómo se detectó:** inspección del historial de commits y comparación contra
  el estado previo de `dev` durante la revisión del PR.
- **Corrección y evidencia:** en el [PR #24](https://github.com/maxemessina/prog4promo/pull/24)
  se reconstruyó el rojo y verde legítimo para conservar el texto y validar con
  Zod (`3e4339e` y `f314162`), documentando con transparencia el alcance.

### 4. Renovación de token CSRF en el menú React

- **Pedido:** verificar el flujo completo de sesión y pedidos del menú React
  (opcional TP3) contra el servidor GraphQL real.
- **Respuesta:** el agente reprodujo login → crear pedido → logout y detectó que
  la mutación siguiente fallaba por token desactualizado.
- **Qué estaba mal o era inseguro:** tras `login` cambiaba la sesión pero el
  cliente reutilizaba el token CSRF del contexto previo, provocando rechazo `403`
  en la mutación posterior.
- **Cómo se detectó:** pruebas de integración en `tests/graphql-menu-react-sesion.test.ts`
  (`727e163`).
- **Corrección y evidencia:** `269b506` renueva/invalida el token tras mutaciones
  en el cliente compartido (`PR #26`), y posteriormente `549fb65` migró el
  bootstrap completo al query GraphQL `tokenCsrf`.

### 5. Desalineación de specs previas durante la migración CSRF

- **Pedido:** avanzar `TFGCO-17` implementando el bootstrap CSRF por GraphQL
  respetando specs aprobadas y TDD.
- **Respuesta:** el agente redactó pruebas rojas para `CA-12` y `CA-14`, pero
  seguían existiendo referencias al viejo `GET /api/csrf-token` en las specs 08 y
  34.
- **Qué estaba mal:** implementar el cambio sin enmendar y aprobar primero las
  specs previas contradecía el contrato vigente y rompía tests anteriores.
- **Cómo se detectó:** revisión cruzada entre `completar-retiro-rest` y las specs
  08/34 antes de implementar.
- **Corrección y evidencia:** se abrieron y aprobaron por PR separado las
  enmiendas de contrato ([PR #28](https://github.com/maxemessina/prog4promo/pull/28),
  [PR #29](https://github.com/maxemessina/prog4promo/pull/29),
  [PR #30](https://github.com/maxemessina/prog4promo/pull/30) y
  [PR #31](https://github.com/maxemessina/prog4promo/pull/31)), y luego se
  implementaron en ciclos ROJO → VERDE separados (`549fb65`, `0baac80` → `e4b973f`,
  `b551d48` → `63a62a0`).

### 6. Aritmética exacta, bloqueo `FOR SHARE` y falso positivo de `check:security`

- **Pedido:** implementar `compatibilidad-precios-pedidos` (PR #31) y `productosAdmin`
  (PR #30) manteniendo `check:security` en verde.
- **Respuesta:** al implementar el cálculo decimal exacto en `src/catalogo.ts`,
  el agente usó `RegExp.prototype.exec(...)` para parsear decimales, y al diseñar
  el bloqueo de filas de productos en `crearPedidoGraphql` evaluó `FOR KEY SHARE`.
- **Qué estaba mal o era riesgoso:**
  1. `exec(` disparó el control estático `CMD-01` de `scripts/check-security.ts`
     (36/37 controles).
  2. En PostgreSQL, `FOR KEY SHARE` solo bloquea cambios sobre columnas clave y
     **no** impide un `UPDATE` concurrente de `precio_base` o `precio_por_gramo`
     (riesgo de carrera en `CA-11`).
- **Cómo se detectó:** ejecución inmediata de `npm run check:security` (falló en
  `src/catalogo.ts:112`) y revisión técnica de semántica de locks de PostgreSQL
  antes de cerrar el bloque.
- **Corrección y evidencia:** se reemplazó `.exec(` por `.match(` en
  `src/catalogo.ts` (recuperando 37/37 en `check:security`) y se usó
  `ORDER BY id FOR SHARE` en `src/services/pedidos-graphql.service.ts` (`e4b973f`).

### 7. Orden de cookie CSRF en helpers de test y carpeta `docker/` en imagen Docker

- **Pedido:** migrar las suites TP4 a `/graphql` y validar toda la pirámide en
  un contenedor Docker aislado.
- **Respuesta:** el agente migró `tests/helpers.ts` creando primero
  `agenteHttp.post('/graphql')` y llamando después a `await tokenCsrf(agenteHttp)`,
  y el `Dockerfile` no copiaba `docker/` dentro de la imagen.
- **Qué estaba mal:** en Supertest, `.post()` congela las cookies actuales del
  agente al instanciarse, por lo que las mutaciones salían sin la cookie `csrf`
  recién emitida (`403 FORBIDDEN`); además `tests/graphql-compatibilidad-historica.test.ts`
  necesitaba leer `docker/initdb/01-esquema.sql` dentro del contenedor.
- **Cómo se detectó:** corrida real de `test:db`, `test:seguridad`, `npm test` y
  `test:e2e` en el stack Docker aislado `tfgco17_test_aislado`.
- **Corrección y evidencia:** `e25a1e7` invirtió el orden de `tokenCsrf()` antes
  de instanciar `.post('/graphql')` en `tests/helpers.ts` y agregó `COPY docker ./docker`
  en `Dockerfile`, logrando 6/6 suites en verde en Docker aislado.

## Sesiones exportadas

- [`docs/sesiones/01-especificacion-sdd.md`](docs/sesiones/01-especificacion-sdd.md) — especificación con OpenSpec.
- [`docs/sesiones/02-implementacion-tdd.md`](docs/sesiones/02-implementacion-tdd.md) — implementación TDD rojo → verde y validación Docker.
- [`docs/sesiones/03-seguridad-graphql.md`](docs/sesiones/03-seguridad-graphql.md) — auditoría de seguridad GraphQL (fallas 25–32 y TP4 migrado).
