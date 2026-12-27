# Bitácora de Uso de IA

El diseño del esquema, las reglas de negocio, la división de tickets y la
revisión de cada PR fueron conducidos por el equipo siguiendo SDD (`OpenSpec`)
y TDD (`AGENTS.md`). El asistente de IA se utilizó como apoyo puntual para
redactar borradores de pruebas, validar casos borde y acelerar tareas repetitivas,
siempre bajo revisión manual antes de integrar.

A continuación se documentan 5 intervenciones puntuales donde la revisión del
equipo detectó errores o huecos en la salida sugerida y aplicó la corrección.
Las sesiones complementarias se encuentran en [`docs/sesiones/`](docs/sesiones/).

## Entradas

### 1. Profundidad GraphQL con fragmentos (falla 27)

- **Pedido:** generar pruebas y una regla de validación de profundidad máxima de
  6 niveles para `POST /graphql`.
- **Respuesta:** el asistente propuso un contador recursivo sobre campos directos.
- **Qué estaba mal o incompleto:** no contemplaba la anidación escondida dentro
  de fragmentos nombrados ni la protección contra fragmentos cíclicos.
- **Cómo se detectó:** revisión manual de casos borde contra la spec 27 y pruebas
  específicas con fragmentos.
- **Cómo se corrigió:** se amplió `limitarProfundidad` en
  `src/graphql/seguridad.ts` con recorrido iterativo de fragmentos y control de
  visitados (`dc3c567` → `9b797c3`, cubierto en `tests/graphql-profundidad.test.ts`
  y `tests/graphql-profundidad-bordes.test.ts`).

### 2. Batching HTTP sin ejecutar resolvers (falla 29)

- **Pedido:** cubrir el rechazo de lotes HTTP manteniendo las operaciones
  individuales en verde.
- **Respuesta:** el asistente deshabilitó `allowBatchedHttpRequests` en Apollo y
  agregó una prueba básica de status HTTP.
- **Qué estaba mal o incompleto:** no verificaba que los resolvers no llegaran a
  ejecutarse ni garantizaba un mensaje público uniforme en castellano antes de
  entrar a Apollo.
- **Cómo se detectó:** revisión del contrato de errores de la spec 29 y pruebas
  con espías sobre resolvers.
- **Cómo se corrigió:** se añadió la guarda temprana `Array.isArray(req.body)` en
  `src/graphql/endpoint.ts` con respuesta `BAD_USER_INPUT` controlada (`8853434`
  → `88908f0`, cubierto en `tests/graphql-batching-http.test.ts`).

### 3. Control de TDD en el PR de reseñas

- **Pedido:** revisar la cobertura de validación con Zod y preservación de texto
  en `crearResena`.
- **Respuesta:** el borrador sugerido alteraba una expectativa sobre código ya
  existente en `dev` para simular un fallo inicial.
- **Qué estaba mal:** forzar un fallo artificial sobre expectativas existentes
  contradice el flujo TDD del equipo (`AGENTS.md`).
- **Cómo se detectó:** auditoría del historial de commits durante la revisión
  del [PR #24](https://github.com/maxemessina/prog4promo/pull/24).
- **Cómo se corrigió:** se descartó el borrador, se escribió el test rojo
  legítimo sobre el comportamiento faltante (`3e4339e`) y se aplicó la
  corrección mínima en `f314162`.

### 4. Renovación de token CSRF tras cambio de sesión en el menú React

- **Pedido:** comprobar el flujo `login → crearPedido → logout` del menú React
  contra el servidor GraphQL.
- **Respuesta:** en el primer intento, el cliente compartido mantenía el token
  CSRF previo después de autenticarse.
- **Qué estaba mal o era inseguro:** reutilizar el token del contexto anónimo
  tras el login hacía fallar la siguiente mutación con `403`.
- **Cómo se detectó:** prueba de integración `tests/graphql-menu-react-sesion.test.ts`
  (`727e163`).
- **Cómo se corrigió:** se invalidó/renovó el token en `src/public/js/graphql.js`
  (`269b506`, [PR #26](https://github.com/maxemessina/prog4promo/pull/26)) y se
  serializó su obtención mediante `query TokenCsrf { tokenCsrf }` (`549fb65`).

### 5. Bloqueo de concurrencia en PostgreSQL y falso positivo en `check:security`

- **Pedido:** implementar la validación exacta de precios y rangos de pedidos
  definida en la spec aprobada ([PR #31](https://github.com/maxemessina/prog4promo/pull/31)).
- **Respuesta:** el asistente propuso `RegExp.prototype.exec()` en `src/catalogo.ts`
  y un bloqueo `FOR KEY SHARE` al leer productos dentro de la transacción de
  `crearPedidoGraphql`.
- **Qué estaba mal o era riesgoso:** `exec(` activó el control estático `CMD-01`
  de `scripts/check-security.ts` (36/37), y `FOR KEY SHARE` en PostgreSQL no
  bloquea actualizaciones concurrentes de columnas de precio (`precio_base`,
  `precio_por_gramo`).
- **Cómo se detectó:** ejecución de `npm run check:security` y revisión técnica
  de locks de PostgreSQL antes de commitear.
- **Cómo se corrigió:** se cambió a `.match()` en `src/catalogo.ts` (37/37) y se
  aplicó `ORDER BY id FOR SHARE` en `src/services/pedidos-graphql.service.ts`
  (`0baac80` → `e4b973f`).
