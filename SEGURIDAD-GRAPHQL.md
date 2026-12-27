# Reflexión de seguridad GraphQL: fallas 25–32

Todas las verificaciones se realizaron contra entorno local aislado (`localhost`
y PostgreSQL de prueba), sin automatizar ataques ni apuntar a sistemas externos.
Las 24 correcciones del TP4 se conservan y están cubiertas por `npm run check:security`
(37/37 controles críticos) y `npm run test:seguridad`.

## 25. Introspección abierta en producción

- **Qué es:** GraphQL expone `__schema` y `__type` para descubrir tipos, queries
  y mutaciones. Dejarla activa en producción revela operaciones administrativas
  como `cambiarRol`, `probarConexion` o `diagnosticoAdmin`.
- **Cómo se observó en localhost:** con `NODE_ENV=development` en `localhost`,
  una consulta `query { __schema { queryType { name } } }` devuelve el esquema
  (`200`), mientras que con `NODE_ENV=production` Apollo rechaza `__schema` y
  `__type` con HTTP `400` (`BAD_USER_INPUT`) sin exponer tipos ni servir Sandbox
  en `GET /graphql`, conservando `__typename` para operaciones normales.
- **Cómo se corrigió:** Apollo Server 4 deshabilita la introspección y la landing
  interactiva cuando `NODE_ENV=production`, y `formatearError` normaliza el error
  de validación sin filtrar detalles del esquema.
- **Test que la cubre:** `tests/graphql-introspeccion.test.ts` (11 tests, incluye
  `__schema`, `__type`, alias, fragmentos y `GET /graphql` en producción).
- **Qué cambiaría en un proyecto real:** desactivar introspección en staging y
  producción, publicar el esquema solo en un registro interno con autenticación
  (schema registry) y combinarlo con listas de operaciones persistidas (persisted
  queries allowlist).

## 26. Abuso de alias

- **Qué es:** un cliente puede invocar la misma operación muchas veces dentro de
  un único `POST /graphql` usando alias (`a1: login(...) a2: login(...)`),
  eludiendo límites por petición HTTP y multiplicando el costo o intentos de login.
- **Cómo se observó en localhost:** enviando una mutación `login` con 11 alias en
  una sola solicitud local a `/graphql`, el servidor la rechaza antes de ejecutar
  resolvers con `BAD_USER_INPUT`, sin invocar `autenticar()` ni reflejar la clave
  ni el token CSRF en la respuesta.
- **Cómo se corrigió:** regla de validación `limitarAlias` en
  `src/graphql/seguridad.ts` (máximo 10 alias por operación, contando fragmentos)
  y conteo de fuerza bruta por intento individual de `login` en
  `src/services/login-rate-limit.service.ts`.
- **Test que la cubre:** `tests/graphql-alias.test.ts`,
  `tests/graphql-alias-login.test.ts` y `tests/graphql-rate-limit-compartido.test.ts`.
- **Qué cambiaría en un proyecto real:** usar almacenamiento distribuido (Redis)
  para el rate limit por cuenta/IP, bloqueo progresivo y monitoreo de ráfagas de
  alias en el gateway/WAF.

## 27. Consultas profundas

- **Qué es:** las relaciones bidireccionales (`Pedido.mesa` → `Mesa.pedidos` →
  `Pedido.mesa` …) permiten armar consultas arbitrariamente anidadas que agotan
  CPU y base de datos.
- **Cómo se observó en localhost:** una consulta anidada con profundidad 7
  (directa o mediante fragmentos nombrados/inline) contra `POST /graphql` es
  rechazada en fase de validación con `BAD_USER_INPUT` antes de ejecutar ningún
  resolver; con profundidad 6 pasa normalmente.
- **Cómo se corrigió:** regla `limitarProfundidad` en `src/graphql/seguridad.ts`
  con tope estricto de 6 niveles, recorriendo también fragmentos y evitando ciclos.
- **Test que la cubre:** `tests/graphql-profundidad.test.ts` y
  `tests/graphql-profundidad-bordes.test.ts`.
- **Qué cambiaría en un proyecto real:** combinar profundidad máxima con timeouts
  por consulta en PostgreSQL (`statement_timeout`) y perfiles de complejidad por
  tipo de cliente (público vs interno).

## 28. Consultas costosas

- **Qué es:** incluso con poca profundidad, pedir listas sin límite o multiplicar
  campos caros puede disparar lecturas masivas en memoria y base de datos.
- **Cómo se observó en localhost:** solicitando listas con `limit: 0`, `limit: -1`
  o `limit: 101` se recibe `BAD_USER_INPUT` antes de tocar la base; una consulta
  cuyo costo estimado supera el presupuesto de 5000 se rechaza con
  `TOO_MANY_REQUESTS`.
- **Cómo se corrigió:** plugin `limitarComplejidad` en `src/graphql/complejidad.ts`
  (presupuesto 5000, multiplicadores de lista y validación Zod de `limit` entre 1
  y 100) más validación explícita en los resolvers de listas y paginación por
  cursor (`despuesId` / `despuesProductoId`).
- **Test que la cubre:** `tests/graphql-complejidad.test.ts`,
  `tests/graphql-complejidad-bordes.test.ts`, `tests/graphql-limites-lista.test.ts`
  y `tests/graphql-limites-lista-bordes.test.ts`.
- **Qué cambiaría en un proyecto real:** calibrar los pesos de costo con métricas
  reales de latencia/CPU (APM), limitar concurrencia por usuario y aplicar cuotas
  de costo por ventana de tiempo (cost-based rate limiting).

## 29. Batching sin límite

- **Qué es:** enviar un arreglo JSON de cientos de operaciones en un solo `POST`
  permite multiplicar trabajo y saltear límites por petición HTTP.
- **Cómo se observó en localhost:** enviando un arreglo JSON (`[{ query: ... }]`)
  a `POST /graphql` en local, Express responde HTTP `400` con
  `BAD_USER_INPUT` («No se permiten lotes de operaciones») sin ejecutar ninguna
  operación; los objetos individuales siguen funcionando.
- **Cómo se corrigió:** `allowBatchedHttpRequests: false` en Apollo Server y
  guarda temprana `Array.isArray(req.body)` en `src/graphql/endpoint.ts`.
- **Test que la cubre:** `tests/graphql-batching-http.test.ts`.
- **Qué cambiaría en un proyecto real:** mantener batching HTTP deshabilitado en
  APIs públicas; si un cliente interno necesitara batching, limitarlo a un tope
  bajo (p. ej. 5) y descontar el costo acumulado del mismo presupuesto/rate limit.

## 30. Autorización por campo ausente

- **Qué es:** proteger solo la query raíz no alcanza si una consulta pública
  (`pedido(id)`) navega hacia una relación privada (`mesa { pedidos { id } }`).
- **Cómo se observó en localhost:** consultando `pedido(id: "1") { mesa { pedidos { id } } }`
  como usuario anónimo o con rol `cliente`, el resolver `Mesa.pedidos` devuelve
  `UNAUTHENTICATED` / `FORBIDDEN` sin consultar el DataLoader; roles `mozo`,
  `barista` y `admin` acceden con caché aislada por solicitud.
- **Cómo se corrigió:** control explícito de sesión y rol en el resolver de campo
  `src/graphql/resolvers/mesa.ts` (`Mesa.pedidos`) y creación de instancias
  nuevas de DataLoader por solicitud en `src/graphql/contexto.ts`.
- **Test que la cubre:** `tests/graphql-autorizacion-campos.test.ts` (TFGCO-8 CA-3),
  `tests/graphql-auth.test.ts` y `tests/graphql-loaders.test.ts`.
- **Qué cambiaría en un proyecto real:** centralizar la política con directivas
  `@auth` declarativas o una capa de autorización obligatoria por defecto
  (deny-by-default) auditada automáticamente contra el SDL en CI.

## 31. Mensajes que filtran el esquema

- **Qué es:** los errores de validación por defecto de GraphQL incluyen
  sugerencias del estilo «Did you mean `cambiarRol`?», revelando operaciones
  ocultas aunque la introspección esté apagada.
- **Cómo se observó en localhost:** enviando campos inexistentes parecidos a
  operaciones reales (`cambiarRo`, `probarConexio`) a `POST /graphql`, la
  respuesta devuelve únicamente el mensaje genérico «La consulta o sus datos son
  invalidos» (`BAD_USER_INPUT`), sin ninguna sugerencia de nombres del esquema.
- **Cómo se corrigió:** `formatearError` en `src/graphql/seguridad.ts` intercepta
  `GRAPHQL_PARSE_FAILED`, `GRAPHQL_VALIDATION_FAILED` y errores de entrada sin
  `path`, reemplazando el mensaje original de GraphQL por uno genérico en
  castellano y ocultando stacks o errores internos (`INTERNAL_SERVER_ERROR`).
- **Test que la cubre:** `tests/graphql-sugerencias.test.ts` y
  `tests/graphql-infra.test.ts` (CA-4 y CA-5).
- **Qué cambiaría en un proyecto real:** registrar el error técnico completo solo
  en logs estructurados internos con correlation ID y redactar toda salida al
  cliente fuera de una lista blanca de códigos públicos.

## 32. Tamaño de petición sin límite

- **Qué es:** un cuerpo HTTP de varios megabytes enviado a `/graphql` puede
  saturar memoria y el parser léxico antes de llegar a las reglas de validación.
- **Cómo se observó en localhost:** enviando un documento de `102400` bytes a
  `POST /graphql` se procesa con normalidad; al enviar `102401` bytes (tanto en
  JSON como en formulario o `Content-Type` no soportado), Express corta la lectura
  con HTTP `413` sin ejecutar GraphQL ni reflejar el cuerpo.
- **Cómo se corrigió:** límite explícito de `100kb` en los middlewares
  `express.json`, `express.urlencoded` y `express.raw` montados sobre
  `POST /graphql` en `src/app.ts` (separado del límite específico de `8mb` que
  usa únicamente `POST /api/admin/imagenes`).
- **Test que la cubre:** `tests/graphql-tamano.test.ts` y
  `tests/graphql-tamano-bordes.test.ts`.
- **Qué cambiaría en un proyecto real:** aplicar límites de tamaño también en el
  reverse proxy / CDN (Nginx, Cloudflare, API Gateway) para cortar cargas
  excesivas antes de que lleguen a Node.js.
