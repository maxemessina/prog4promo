# Comparativa: REST vs GraphQL

## Qué se ganó y qué se perdió con la migración

La migración concentró las operaciones de negocio en `POST /graphql` con un
esquema SDL tipado (`src/graphql/schema.graphql`), tipos generados sin `any`
y resolvers que delegan en los mismos servicios y reglas de dominio del TP4.

- **Qué se ganó:** cada pantalla pide únicamente los campos que usa (el catálogo
  público bajó de 5.793 B a 4.215 B y el listado de usuarios de 909 B a 249 B),
  se consolidaron múltiples llamadas de reportes y relaciones en menos viajes
  HTTP (`ResumenVentasAdmin` reemplazó 6 GET REST por 1 operación; `ColaBarraAdmin`
  devuelve pedidos, mesa, ítems y productos en 1 llamada con DataLoader para
  evitar N+1 en SQL), y el contrato queda validado de punta a punta con SDL + Zod.
- **Qué se perdió / nueva complejidad:** se perdió la caché HTTP automática por
  URL de `GET`, la observabilidad directa por ruta/código HTTP en logs de proxy,
  y se sumaron superficies de riesgo propias de GraphQL (introspección, alias,
  profundidad, complejidad, batching, autorización por campo anidado y tamaño de
  documento) que exigen controles dedicados en `src/graphql/seguridad.ts` y
  `src/graphql/complejidad.ts`.

## Aspectos clave comparados

- **Caché HTTP:** en REST, recursos de lectura por `GET` (como `/api/productos`)
  pueden aprovechar `ETag`, `Cache-Control` y cachés intermedias. En GraphQL
  todas las operaciones viajan por `POST /graphql`, por lo que las cachés HTTP
  estándar no cachean respuestas automáticamente; hace falta caché en cliente o
  persisted queries por GET (nunca para datos privados ni tokens CSRF).
- **Códigos de estado HTTP:** en REST los errores se expresan en el status HTTP
  (400, 401, 403, 404, 429, 500). En GraphQL los errores de dominio suelen
  viajar con HTTP `200` dentro de `errors[].extensions.code` (`BAD_USER_INPUT`,
  `NOT_FOUND`, `UNAUTHENTICATED`, `FORBIDDEN`, `TOO_MANY_REQUESTS`,
  `INTERNAL_SERVER_ERROR`), mientras que errores de transporte/CSRF/tamaño
  pueden devolver 400/403/413. El módulo cliente único (`public/js/graphql.js`)
  comprueba tanto `respuesta.ok` como `resultado.errors`.
- **Subida de archivos:** `POST /api/admin/imagenes` se conservó como única
  ruta funcional REST (junto con `GET /api/salud` para el healthcheck de Docker),
  manteniendo sesión, rol `admin`, CSRF, lista blanca de extensiones/magic
  numbers y límite de 700 KB. Subir binarios por GraphQL amplía el tamaño del
  parser y agrega riesgos innecesarios.

## Medición real de peticiones HTTP (antes y después)

Medición ejecutada en entorno local aislado con PostgreSQL 16 y datos iniciales
equivalentes, registrando todas las solicitudes `Fetch/XHR` de red desde
**Chromium 159.0.8154.58** (26/12/2026, rol `admin`, sin caché previa):
- **Versión REST:** commit `0ca41bd` (panel admin sobre `/api/*`).
- **Versión GraphQL:** commit `e25a1e7` (`TFGCO-17` con rutas REST retiradas).

| Recorrido equivalente (`/admin.html`, rol `admin`) | REST (`0ca41bd`) | GraphQL (`e25a1e7`) | Variación |
|---|---:|---:|---:|
| Carga inicial post-login (CSRF + login + panel/pedidos) | **12** peticiones | **8** peticiones | **−33%** |
| Recarga del panel autenticado (`/admin.html`) | **11** peticiones | **7** peticiones | **−36%** |
| Refresco del panel (`#btn-refrescar`: pedidos, resumen, productos, usuarios) | **9** peticiones | **5** peticiones | **−44%** |
| Carga de usuarios (payload de respuesta) | **909 B** | **249 B** | **−73%** |
| Carga del catálogo en panel vs sitio público | **5.793 B** | **4.215 B** | **−27%** |

**Detalle del refresco del panel:** en REST se dispararon 9 `GET`
(`/api/pedidos`, `/api/productos`, `/api/admin/usuarios`, `/api/reportes/facturacion`
×2, `/api/reportes/mas-vendido` ×2, `/api/reportes/ticket-promedio`,
`/api/reportes/cantidad-vendida`). En GraphQL se ejecutaron 5 `POST /graphql`
(`ResumenVentasAdmin`, `Pedidos`, `Usuarios` y `ProductosAdmin` en 2 páginas por
el límite seguro `limit: 20` de la falla 28). En la pantalla de barra,
`ColaBarraAdmin` trae pedidos, mesa e ítems en 1 sola petición HTTP.
