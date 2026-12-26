# Comparativa: REST vs GraphQL

## Alcance

La migración concentra las operaciones de negocio en `POST /graphql`: el
cliente solicita los campos necesarios y puede consultar relaciones en una
operación. Esto no garantiza por sí solo menos consultas SQL ni mejor
rendimiento; hay que medir y usar batching cuando corresponda.

- **Caché HTTP:** una consulta REST por GET puede aprovechar cachés HTTP si
  sus cabeceras lo permiten. Las consultas GraphQL de esta aplicación usan
  POST y no obtienen automáticamente ese beneficio; requieren una estrategia
  de caché apropiada. Los tokens y datos privados no deben cachearse.
- **Códigos y errores:** REST puede expresar errores con estados HTTP como 403
  o 404. GraphQL puede responder 200 y detallar errores en `errors` con
  `extensions.code`; también puede devolver errores de transporte HTTP. El
  cliente debe comprobar ambos.
- **Imágenes:** `POST /api/admin/imagenes` sigue siendo REST, con permisos y
  CSRF. El objetivo final conserva además `GET /api/salud`; todavía existen
  otras rutas REST mientras sus consumidores se migran y verifican.
- **Peticiones de pedidos:** pendiente de medición real en DevTools. No se
  presenta como medición un recuento deducido del código.

## Protocolo para la medición pendiente

En un entorno local aislado y con datos equivalentes, abrir DevTools → Network,
filtrar Fetch/XHR y limpiar el registro. En la versión REST, cargar la misma
pantalla de pedidos y registrar cantidad, URL y método de cada petición hasta
que termine de cargar. Repetir con la versión GraphQL, mismo rol, datos,
filtros y estado de caché. Anotar versión/commit, navegador y fecha; distinguir
la carga inicial, autenticación, token CSRF, reintentos y recargas posteriores.
No incluir cookies, tokens, credenciales ni datos personales en la evidencia.

| Recorrido equivalente | REST | GraphQL |
|---|---:|---:|
| Pantalla de pedidos, carga medida en DevTools | Pendiente | Pendiente |

La comparación solo se completa cuando se registren los resultados reales de
ambas versiones y sus condiciones; no confundir peticiones HTTP con consultas
SQL internas.