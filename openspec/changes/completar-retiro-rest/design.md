# Diseno propuesto para TFGCO-17

**Pendiente de revision y aprobacion.** Los nombres, tipos y decisiones de
este documento son propuestos; no autorizan implementacion anticipada.

## Inventario y equivalencia

| Consumidor o ruta | Situacion y destino propuesto |
|---|---|
| Panel: `/api/admin/productos` | Alta, edicion y baja logica por GraphQL; se agrega lectura administrativa paginada con los datos editables. La lectura publica actual no los expone todos y su limite predeterminado no alcanza para listar el catalogo completo. |
| Panel: `/api/reportes/facturacion`, `cantidad-vendida`, `mas-vendido`, `ticket-promedio` | Resumen administrativo GraphQL. Los reportes REST actuales no requieren sesion: no copiar esa falta de proteccion. |
| Panel: `/api/reportes/ventas-por-variedad` | Detalle administrativo paginado por producto. `reportePorOrigen` agrupa por origen y no es equivalente. |
| Panel: `/api/admin/cambiar-contrasena` | Mutacion que cambia solamente la contrasena del administrador de la sesion. No devolver el registro de usuario ni el hash. |
| Panel: `/api/_diagnostico` | Query ADMIN con mensaje y version generales; no datos internos ni secretos. |
| `public/js/graphql.js` y panel: `/api/csrf-token` | Query GraphQL para obtener el token y establecer la cookie anonima cuando corresponda; tambien la usa la subida REST. |
| Panel: `/api/admin/imagenes` | Se conserva POST con autenticacion ADMIN, CSRF y validaciones actuales. |
| `/api/salud` | Se conserva GET. |
| REST de sesion, productos, pedidos, comentarios y otras rutas admin | Comprobar cada operacion y consumidor antes de retirar; las operaciones GraphQL existentes no prueban por si solas equivalencia completa. |
| Frontend React | Usa el cliente GraphQL compartido; verificar tambien el bundle servido, no solo el fuente. |
| Tests, helpers, fixtures E2E y scripts | Algunos consumen REST directamente, incluido el bootstrap CSRF de E2E. Inventariar y migrar o reemplazar cobertura con revision; no borrar pruebas para obtener verde. |

El panel no ofrece actualmente una accion visible para cargar un producto en
el formulario de edicion: el nuevo contrato debe permitir completar esa
funcionalidad exigida por la spec 34, sin afirmar que ya funciona.

### Contratos residuales que requieren decision

- `GET /api/productos/variedades` incluye variedades de la tabla, tambien
  de productos inactivos; no se presume equivalente a la lista publica actual.
- `POST /api/pedidos` recibe mesa textual y cliente, y su listado filtra por
  mesa textual. El contrato GraphQL usa mesa normalizada y otras reglas de
  entrada y autorizacion; debe documentarse la migracion de cada consumidor.
- `DELETE /api/comentarios/:id` no tiene mutacion GraphQL equivalente.
- `PUT /api/admin/usuarios/:id` admite nombre, usuario, rol y contrasena;
  `cambiarRol` solo cubre rol y `cambiarMiContrasena` solo la propia clave.
- El login REST y las pruebas de rate limiting compartido tambien requieren
  un plan de cobertura al desaparecer ese transporte.

Para cada caso el equipo debe aprobar un reemplazo o aceptar expresamente
que no forma parte del alcance y se elimina. No se inventa una equivalencia
ni se decide retirar esas capacidades en este borrador.

### Enmienda propuesta: limites y precio de productos

La spec aprobada dejo pendientes las longitudes y permite precios base y por
gramo con centavos, pero tanto `ProductoAdministrable.precio` como
`Producto.precio` son `Int!`. Por ejemplo, base `0.01` y cero gramos produce
un precio fraccionario que GraphQL no puede serializar. Un precio entero de
2147483647 tambien puede producir un subtotal o total fuera de `Int` al
comprar varias unidades; en el servicio actual el pedido se persiste antes
de devolver la respuesta. Esta incompatibilidad requiere revision explicita.

Se propone mantener `Int`, fijar los limites de texto de la spec 35 y aceptar
solo combinaciones cuyo precio final exacto sea entero y representable. Las
validaciones deben operar en centavos enteros, no redondear ni depender de
aproximaciones binarias. Ademas, se propone rechazar un pedido cuyo subtotal
o total no sea representable antes de cualquier escritura. La regla de
pedidos requiere actualizar su spec y completar su propio ciclo rojo/verde;
esta propuesta no autoriza por si sola ese cambio.

Antes del despliegue, comprobar en una base aislada que la lectura y la compra
de productos existentes sigue siendo compatible; acordar por separado el
tratamiento de las filas incompatibles sin modificarlas automaticamente.
Revisar el comportamiento de las rutas y consumidores REST durante la
transicion. Alternativamente, el equipo puede rechazar esta propuesta y
disenar tipos decimales en todo el contrato publico, pedidos y clientes; no
se considera equivalente cambiar solo el tipo administrativo.

## Decisiones propuestas

1. Los campos nuevos del panel requieren ADMIN del lado del servidor; anonimo
   recibe `UNAUTHENTICATED` y otros roles `FORBIDDEN`. Los resolvers validan
   entradas y delegan a servicios; no duplican SQL ni precios de dominio.
2. Productos se guardan mediante variables y campos explicitos. Una baja
   desactiva sin borrar historial; nombres duplicados y recursos inexistentes
   producen errores controlados. La edicion conserva el precio base, precio
   por gramo y demas campos aun cuando no aparezcan en el catalogo publico.
3. Las cantidades y valores monetarios agregados se devuelven como texto
   decimal sin notacion exponencial para no truncar resultados de PostgreSQL
   ni depender del rango de `Int`. El cliente valida y formatea; no convierte
   errores o valores invalidos en cero. Los datos monetarios de entrada usan
   texto decimal no negativo, como maximo dos decimales y el rango de
   `NUMERIC(10,2)`. Esta representacion debe revisarse antes de aprobar.
4. Las listas administrativas de productos y detalle de ventas usan
   paginacion estable por ID de producto, limite por defecto 20 y maximo 100;
   el panel recorre paginas para no omitir silenciosamente resultados.
   `ventasPorVariedad` conserva el comportamiento actual: origenes no
   permitidos devuelven lista vacia. Los totales y unidades son historicos
   sobre todos los pedidos, como en los servicios actuales; no se reemplazan
   por el reporte por origen con fechas. En empates de mas vendido se propone
   escoger el menor ID para hacer determinista el resultado.
5. Se propone `Query.tokenCsrf: String!` por POST `/graphql`. El resolver
   reutiliza el mecanismo existente de emision asociado al contexto de sesion
   o cookie anonima, sin recibir una identidad proporcionada por el cliente.
   La respuesta que contiene el token se marca `Cache-Control: no-store`; no
   se registra ni se incluye en errores. No relajar origen, cookie, validacion
   de token, limites GraphQL ni protecciones de Apollo.
6. El cliente comparte la obtencion de token entre GraphQL e imagenes, sin
   mezclarla recursivamente con el helper que necesita token para mutaciones.
   Los cambios de sesion invalidan el token cacheado; solicitudes concurrentes
   no deben reutilizar tokens de otro contexto. Si obtenerlo falla, no se
   envia la operacion protegida ni se informa exito.
7. El retiro es el ultimo paso: primero implementar y desplegar reemplazos
   compatibles, migrar clientes y pruebas, comprobar ausencia de consumidores
   conocidos y guardar evidencia. La actualizacion de ambas specs anteriores
   ocurre tras aprobacion, junto con los cambios dependientes; mientras tanto
   sigue vigente el endpoint CSRF actual.

## Riesgos y rollback

- El inventario local no garantiza que no haya consumidores externos: el
  equipo debe confirmarlo antes de retirar rutas. Si los hay, se acuerda su
  migracion y ventana de compatibilidad; no se elimina la API prematuramente.
- El rollback previo al retiro restaura clientes sobre las rutas aun presentes.
  Tras el retiro requiere redeplegar una version compatible de servidor y
  clientes, sin borrar datos ni revertir cambios de dominio. Debe probarse en
  un entorno aislado con copias o fixtures, nunca en una base compartida.
- El cambio de bootstrap necesita probar login, logout, token anonimo,
  renovacion, concurrencia e imagenes en HTTP real. No se debe sustituir la
  comprobacion CSRF por CORS o por el tipo de contenido.
- Las pruebas TDD deben fallar por el criterio ausente y tener commits rojo y
  verde separados. No reinterpretar regresiones ya verdes como evidencia roja.
