# ☕ Cafetería Origen — proyecto didáctico de Ciberseguridad

> Sitio web + API de una cafetería de especialidad para el práctico de
> **Redes y Seguridad (Programación IV)**. El TP4 partió de una aplicación
> deliberadamente vulnerable; el TP final agrega correcciones y GraphQL.
>
> La historia es la de **Valentina**, que abrió una cafetería de especialidad y
> necesita ordenar los pedidos que hoy anota en un cuaderno.

El proyecto conserva parte de la documentación histórica del TP4. Sus
descripciones de vulnerabilidades y de funcionalidades pendientes reflejan
el punto de partida y no deben tomarse como una auditoría del estado actual.

## TP final: especificaciones y TDD

La herramienta SDD elegida es **OpenSpec**. Las specs del TP final viven
en [`openspec/changes/`](openspec/changes/); las reglas para agentes y equipo
estan en [`AGENTS.md`](AGENTS.md). Una spec debe ser revisada y aprobada por
otro integrante en un PR antes de implementar su funcionalidad.

Por cada criterio de aceptacion: spec aprobada → test rojo (commit separado) →
implementacion verde (otro commit) → refactor opcional. Los nombres de tests
identifican el CA y no se cambian expectativas para forzar el verde. Cada
funcionalidad se integra mediante una rama y un PR revisado.

Para consultar OpenSpec 2.4.1 sin instalarlo globalmente, con Node.js 22.20
o superior:

```powershell
$env:OPENSPEC_TELEMETRY = '0'
npm exec --yes --package '@fission-ai/openspec@2.4.1' -- openspec status --change especificar-migracion-graphql
```

Para trabajar fuera de Docker se necesita **Node.js 22.20.0 o superior**.
Instalar las dependencias con `npm ci`; Docker utiliza Node.js 22 e instala
las versiones fijadas en `package-lock.json`.

`POST /graphql` implementa las consultas y mutaciones del SDL en
[`src/graphql/schema.graphql`](src/graphql/schema.graphql). Cada solicitud
utiliza su propia sesión y loaders; sin sesión válida, el contexto contiene
`sesion: null`. Las mutaciones requieren el token CSRF vigente y la cookie de
sesión correspondiente. Los errores internos devuelven un mensaje genérico.
Las defensas y sus límites se describen en
[`SEGURIDAD-GRAPHQL.md`](SEGURIDAD-GRAPHQL.md).

### Operaciones GraphQL

El SDL enlazado es la referencia completa de argumentos, tipos y nulabilidad.
Las operaciones disponibles son:

| Tipo | Operación | Uso |
|---|---|---|
| Query | `productos`, `producto` | Catálogo público y filtros parametrizados |
| Query | `pedido`, `pedidos`, `colaBarra` | Pedidos y cola de la barra |
| Query | `resenas` | Reseñas públicas |
| Query | `reportePorOrigen`, `usuarios` | Reporte por origen y listado de usuarios (`ADMIN`) |
| Query | `productosAdmin`, `resumenVentasAdmin`, `ventasVariedadAdmin`, `diagnosticoAdmin` | Gestión y reportes del panel administrativo (`ADMIN`) |
| Query | `yo`, `tokenCsrf` | Usuario de la sesión actual (`null` si anónimo) y bootstrap CSRF |
| Mutation | `login`, `logout` | Inicio y cierre de sesión con cookie |
| Mutation | `crearPedido`, `cambiarEstadoPedido` | Creación y avance de estado de pedidos |
| Mutation | `crearResena` | Crear una reseña (usuario logueado) |
| Mutation | `crearProductoAdmin`, `actualizarProductoAdmin`, `desactivarProductoAdmin` | Alta, edición y baja lógica de productos (`ADMIN`) |
| Mutation | `cambiarRol`, `cambiarMiContrasena`, `probarConexion` | Administración segura (`ADMIN`) |

Las operaciones y relaciones protegidas comprueban la sesión y el rol en sus
resolvers; por ejemplo, `Mesa.pedidos` requiere `MOZO`, `BARISTA` o `ADMIN`.
Toda la API funcional vive en `POST /graphql`; bajo `/api/*` únicamente se
conservan `GET /api/salud` (healthcheck) y `POST /api/admin/imagenes` (subida
de imágenes del panel con sesión, rol `ADMIN`, CSRF y validación de tipo/tamaño).

#### Ejemplos con operaciones nombradas y variables

Estos ejemplos corresponden al SDL final (`src/graphql/schema.graphql`). Enviar
por `POST /graphql` un objeto JSON con `query`, `operationName` y `variables`;
elegir una sola operación del bloque por solicitud. Los IDs son ejemplos: deben
reemplazarse por registros existentes de una base de prueba aislada.

Las mutaciones requieren cookie y token CSRF vigente. El token se obtiene
mediante `query TokenCsrf { tokenCsrf }` en `POST /graphql` y se envía en la
cabecera `X-CSRF-Token`, conservando las cookies; después de iniciar o cerrar
sesión hay que obtener uno nuevo. No publicar contraseñas, cookies ni tokens en
capturas o logs. Las operaciones administrativas requieren `ADMIN`; la cola
admite `BARISTA` o `ADMIN`, y la lista de pedidos admite `MOZO`, `BARISTA` o
`ADMIN`. Crear pedidos requiere `CLIENTE`, `MOZO` o `ADMIN`; cambiar estados
requiere `BARISTA` o `ADMIN`. Crear una reseña requiere sesión.

```graphql
query TokenCsrf {
  tokenCsrf
}

query Productos($filtro: FiltroProductos, $limit: Int) {
  productos(filtro: $filtro, limit: $limit) { id nombre tipo precio }
}

query Producto($id: ID!) {
  producto(id: $id) { id nombre tipo precio }
}

query Pedido($id: ID!) {
  pedido(id: $id) { id estado total mesa { numero } }
}

query Pedidos($limit: Int) {
  pedidos(limit: $limit) { id estado total }
}

query ColaBarra($limit: Int) {
  colaBarra(limit: $limit) { id estado total items { cantidad producto { nombre } } }
}

query Resenas($limit: Int) {
  resenas(limit: $limit) { autor texto puntaje }
}

query ReportePorOrigen($desde: String, $hasta: String, $limit: Int) {
  reportePorOrigen(desde: $desde, hasta: $hasta, limit: $limit) {
    origen unidades facturado
  }
}

query Usuarios($limit: Int) {
  usuarios(limit: $limit) { id usuario rol }
}

query ProductosAdmin($despuesId: ID, $limit: Int) {
  productosAdmin(despuesId: $despuesId, limit: $limit) {
    id nombre tipo variedad tamanio gramosCafe precioBase precioPorGramo descripcion precio
  }
}

query ResumenVentasAdmin {
  resumenVentasAdmin {
    facturado pedidos ticketPromedio
    masVendido { id nombre tipo unidades }
    cantidadPorTipo { tipo unidades }
  }
}

query VentasVariedadAdmin($variedad: String!, $despuesProductoId: ID, $limit: Int) {
  ventasVariedadAdmin(variedad: $variedad, despuesProductoId: $despuesProductoId, limit: $limit) {
    productoId variedad nombre unidades total
  }
}

query DiagnosticoAdmin {
  diagnosticoAdmin { mensaje version }
}

query Yo {
  yo { id usuario rol }
}

mutation Login($usuario: String!, $contrasena: String!) {
  login(usuario: $usuario, contrasena: $contrasena) { id usuario rol }
}

mutation Logout {
  logout
}

mutation CrearPedido($input: NuevoPedidoInput!) {
  crearPedido(input: $input) { id estado total }
}

mutation CambiarEstadoPedido($id: ID!, $estado: EstadoPedido!) {
  cambiarEstadoPedido(id: $id, estado: $estado) { id estado }
}

mutation CrearResena($texto: String!, $puntaje: Int!) {
  crearResena(texto: $texto, puntaje: $puntaje) { id texto puntaje }
}

mutation CrearProductoAdmin($input: DatosProductoAdminInput!) {
  crearProductoAdmin(input: $input) { id nombre precio }
}

mutation ActualizarProductoAdmin($id: ID!, $input: DatosProductoAdminInput!) {
  actualizarProductoAdmin(id: $id, input: $input) { id nombre precio }
}

mutation DesactivarProductoAdmin($id: ID!) {
  desactivarProductoAdmin(id: $id)
}

mutation CambiarRol($usuarioId: ID!, $rol: Rol!) {
  cambiarRol(usuarioId: $usuarioId, rol: $rol) { id usuario rol }
}

mutation CambiarMiContrasena($nueva: String!) {
  cambiarMiContrasena(nueva: $nueva)
}

mutation ProbarConexion($host: String!) {
  probarConexion(host: $host)
}
```

| `operationName` | Ejemplo de `variables` |
|---|---|
| `TokenCsrf`, `Yo`, `Logout`, `ResumenVentasAdmin`, `DiagnosticoAdmin` | `{}` |
| `Productos` | `{"filtro":{"tipo":"EXPRESO"},"limit":20}` |
| `Producto`, `Pedido`, `DesactivarProductoAdmin` | `{"id":"1"}` |
| `Pedidos`, `ColaBarra`, `Resenas`, `Usuarios` | `{"limit":20}` |
| `ProductosAdmin` | `{"despuesId":null,"limit":20}` |
| `ReportePorOrigen` | `{"desde":"2026-01-01","hasta":"2026-12-31","limit":20}` |
| `VentasVariedadAdmin` | `{"variedad":"Brasil","despuesProductoId":null,"limit":20}` |
| `Login` | `{"usuario":"<usuario-de-prueba>","contrasena":"<contrasena-de-prueba>"}` |
| `CrearPedido` | `{"input":{"mesaId":1,"items":[{"productoId":"1","cantidad":1}]}}` |
| `CambiarEstadoPedido` | `{"id":"1","estado":"EN_PREPARACION"}` |
| `CrearResena` | `{"texto":"Muy buen café","puntaje":5}` |
| `CrearProductoAdmin` | `{"input":{"nombre":"Café nuevo","tipo":"EXPRESO","variedad":"Colombia","tamanio":"Mediano","gramosCafe":27,"precioBase":"2500.00","precioPorGramo":"180.00","descripcion":"Nota cítrica"}}` |
| `ActualizarProductoAdmin` | `{"id":"1","input":{"nombre":"Café editado","tipo":"EXPRESO","variedad":"Colombia","tamanio":"Mediano","gramosCafe":27,"precioBase":"2500.00","precioPorGramo":"180.00","descripcion":"Editado"}}` |
| `CambiarRol` | `{"usuarioId":"2","rol":"CLIENTE"}` |
| `CambiarMiContrasena` | `{"nueva":"<nueva-clave-de-prueba>"}` |
| `ProbarConexion` | `{"host":"localhost"}` |

### Entregables del TP Final

- **Reflexiones de seguridad (fallas 25–32):** [`SEGURIDAD-GRAPHQL.md`](SEGURIDAD-GRAPHQL.md)
- **Comparativa REST vs GraphQL (medida en Chromium):** [`REST-VS-GRAPHQL.md`](REST-VS-GRAPHQL.md)
- **Bitácora crítica de uso de IA:** [`USO-DE-IA.md`](USO-DE-IA.md)
- **Reglas para agentes y equipo:** [`AGENTS.md`](AGENTS.md)
- **Sesiones exportadas (SDD, TDD y seguridad):** [`docs/sesiones/`](docs/sesiones/)
- **Especificaciones OpenSpec:** [`openspec/changes/`](openspec/changes/)

Las mutaciones modifican datos salvo la prueba de conexión; ejecutar ejemplos
solo en un entorno aislado. El cambio de estado debe respetar la transición
actual del pedido y `CambiarRol` no permite cambiar el propio rol. Revisar
`errors` incluso si el servidor responde HTTP 200.

Al modificar el SDL, ejecutar `npm run codegen` para regenerar los tipos de
resolvers en `src/graphql/generated/resolvers-types.ts`; no editar ese archivo
a mano. El plugin local usa el generador oficial y reemplaza los `any` de sus
tipos auxiliares de suscripcion por `unknown`; si el plugin de resolvers produce
`any` en otras declaraciones, la generacion falla. Verificar con
`npm run typecheck` y `npm run test:graphql:infra`.
Para ejecutar todas las pruebas GraphQL actuales y la compatibilidad del
middleware CSRF, usar `npm run test:graphql` con una base de prueba aislada:
algunas pruebas crean y borran datos. Verificar siempre el destino antes de
ejecutarlas.
La documentacion del TP4 de abajo describe la base REST existente.

---

## 1. Levantar el proyecto

Requisitos: **Docker Desktop** (o Docker Engine + Compose v2).
Desde la carpeta del proyecto, copiar `.env.example` a `.env` si todavía no
existe y configurar `POSTGRES_PASSWORD` y `SESSION_SECRET` con valores propios.
No subir `.env` al repositorio. La contraseña de `DB_PASSWORD` debe coincidir
con la del rol `origen_app` creado en `docker/initdb`; la configuración de
ejemplo es solo para desarrollo local aislado.

```powershell
if (-not (Test-Path -LiteralPath .env)) {
  Copy-Item .env.example .env
}
```

El comando no sobrescribe un `.env` existente. Verificar que los nombres de
contenedores, red y puerto definidos en `docker-compose.yml` no estén ocupados
por otro entorno antes de iniciar.

```bash
docker compose up -d --build
```

| Qué | Dónde |
|---|---|
| Sitio web | http://localhost:8080 |
| Panel de administración | http://localhost:8080/admin.html |
| Cola de barra (BARISTA o ADMIN) | http://localhost:8080/barra.html |
| API | http://localhost:8080/api |
| Healthcheck | http://localhost:8080/api/salud |

> **Si el puerto 8080 está ocupado** (es muy común en máquinas con varios
> proyectos): `export APP_PORT=8090` (Linux/macOS) o `$env:APP_PORT=8090`
> (PowerShell) antes de `docker compose up -d`.

Otros comandos:

```bash
docker compose ps              # estado de los contenedores
docker compose logs -f app     # logs de la aplicación
docker compose restart app     # reiniciar tras editar código
docker compose down            # bajar los contenedores
docker compose down -v         # bajar TODO y borrar la base (volumen)
```

### Editar código

El código está **montado desde el host** (`./src`, `./tests`, `./scripts`), así que
se edita con el IDE y el contenedor toma los cambios al reiniciar:

```bash
docker compose restart app
```

### Correr los tests

Hay **dos baterías**, y conviene entender la diferencia:

| Comando | Qué cubre | Requiere Docker |
|---|---|---|
| `npm test` | Unitarios, resolvers, integración HTTP sin DB y frontend (`test:graphql` + `test:frontend`) | No |
| `npm run test:db` | Funcionales TP4 migrados a GraphQL + integración GraphQL contra PostgreSQL | Sí (base aislada) |
| `npm run test:seguridad:graphql` | Batería GraphQL fallas 25–32, CSRF, rate limit y retiro REST | No |
| `npm run test:seguridad` | Batería TP4 migrada a GraphQL (1–24) + `test:seguridad:graphql` (25–32) | Sí (base aislada) |
| `npm run check:security` | Checklist estático de seguridad (37/37 controles críticos) | No |
| `npm run test:e2e` | Recorridos Playwright en Chromium con `resetearE2E` y `sembrarE2E` | Sí (`docker-compose.test.yml`) |
| `npm run codegen` / `npm run typecheck` | Generación de tipos de resolvers desde SDL (sin `any`) y chequeo TypeScript `strict` | No |

```bash
docker compose -p origen-e2e -f docker-compose.test.yml exec app-test npm test
docker compose -p origen-e2e -f docker-compose.test.yml exec app-test npm run test:seguridad
docker compose -p origen-e2e -f docker-compose.test.yml exec app-test npm run test:graphql
docker compose -p origen-e2e -f docker-compose.test.yml exec app-test npm run test:todo
```

Las baterias funcional y de seguridad escriben en la base configurada. Ejecutar
`npm run test:db`, `npm run test:seguridad` y `npm run test:todo` solo con una
base de prueba aislada y despues de verificar su destino.

#### Integración de DataLoader y panel con PostgreSQL

`tests/graphql-loaders-db.test.ts` y `tests/graphql-admin-panel-integracion.test.ts`
comprueban relaciones, conteo SQL para 1 y 20 pedidos, claves repetidas o
ausentes, aislamiento entre usuarios y CRUD del panel contra PostgreSQL real.
Requieren una base **descartable y vacía**, local, llamada `origen_tfgco17_test`;
sin `TFGCO17_DB_INTEGRATION=true` se omiten para no tocar bases compartidas.

```powershell
$nombre = "tfgco17-test-$([guid]::NewGuid().ToString('N').Substring(0, 8))"
$initdb = (Resolve-Path .\docker\initdb).Path
docker run -d --rm --name $nombre -e POSTGRES_USER=tfgco17_test -e POSTGRES_PASSWORD=tfgco17_local_only -e POSTGRES_DB=origen_tfgco17_test -p '127.0.0.1::5432' --mount "type=bind,source=$initdb,target=/docker-entrypoint-initdb.d,readonly" postgres:16-alpine
```

Cuando `docker logs $nombre` indique `database system is ready to accept connections`
por segunda vez:

```powershell
$puerto = (docker port $nombre 5432/tcp).Split(':')[-1]
$env:DB_HOST = '127.0.0.1'
$env:DB_PORT = $puerto
$env:DB_NAME = 'origen_tfgco17_test'
$env:DB_USER = 'tfgco17_test'
$env:DB_PASSWORD = 'tfgco17_local_only'
$env:SESSION_SECRET = 'tfgco17_session_local_only'
$env:TFGCO17_DB_INTEGRATION = 'true'
npx vitest run --maxWorkers=1 tests\graphql-loaders-db.test.ts
npx vitest run --pool=threads --maxWorkers=1 tests\graphql-admin-panel-integracion.test.ts
docker stop $nombre
Remove-Item Env:\TFGCO17_DB_INTEGRATION, Env:\DB_HOST, Env:\DB_PORT, Env:\DB_NAME, Env:\DB_USER, Env:\DB_PASSWORD, Env:\SESSION_SECRET
```

El contenedor publica el puerto solo en localhost y `--rm` elimina su volumen
anónimo al detenerlo. Las contraseñas anteriores son exclusivas de esta prueba
descartable.

#### Integración de DataLoader y panel con PostgreSQL

`tests/graphql-loaders-db.test.ts` comprueba las relaciones, el conteo SQL para
1 y 20 pedidos, las claves repetidas o ausentes y el aislamiento entre usuarios
contra PostgreSQL real. Es una prueba opcional que modifica datos: requiere
una base **descartable y vacía**, local, llamada `origen_tfgco17_test`. Sin
`TFGCO17_DB_INTEGRATION=true` se omite; nunca usar una base compartida.

Con Docker y las dependencias de Node instaladas, abrir una ventana PowerShell
nueva para esta prueba y, desde la raíz del proyecto, ejecutar:

```powershell
$nombre = "tfgco17-test-$([guid]::NewGuid().ToString('N').Substring(0, 8))"
$initdb = (Resolve-Path .\docker\initdb).Path
docker run -d --rm --name $nombre -e POSTGRES_USER=tfgco17_test -e POSTGRES_PASSWORD=tfgco17_local_only -e POSTGRES_DB=origen_tfgco17_test -p '127.0.0.1::5432' --mount "type=bind,source=$initdb,target=/docker-entrypoint-initdb.d,readonly" postgres:16-alpine
```

Esperar a que termine la inicialización, verificable con:

```powershell
docker logs $nombre
```

Cuando el log indique `database system is ready to accept connections` **por
segunda vez**, ejecutar:

```powershell
$puerto = (docker port $nombre 5432/tcp).Split(':')[-1]
$env:DB_HOST = '127.0.0.1'
$env:DB_PORT = $puerto
$env:DB_NAME = 'origen_tfgco17_test'
$env:DB_USER = 'tfgco17_test'
$env:DB_PASSWORD = 'tfgco17_local_only'
$env:SESSION_SECRET = 'tfgco17_session_local_only'
$env:TFGCO17_DB_INTEGRATION = 'true'
npx vitest run --maxWorkers=1 tests\graphql-loaders-db.test.ts
npx vitest run --pool=threads --maxWorkers=1 tests\graphql-admin-panel-integracion.test.ts
docker stop $nombre
Remove-Item Env:\TFGCO17_DB_INTEGRATION, Env:\DB_HOST, Env:\DB_PORT, Env:\DB_NAME, Env:\DB_USER, Env:\DB_PASSWORD, Env:\SESSION_SECRET
```

El contenedor publica el puerto solo en localhost y `--rm` elimina su volumen
anónimo al detenerlo. Las contraseñas anteriores son exclusivas de esta prueba
descartable. Si se interrumpe la prueba, detener el contenedor indicado antes de
terminar.

Estas pruebas del panel están deshabilitadas sin `TFGCO17_DB_INTEGRATION=true`
y usan tablas temporales en una conexión dedicada. Mientras las operaciones
estén pendientes, sus pruebas fallan en rojo.

#### Pruebas E2E aisladas

Las pruebas E2E borran y recrean los datos de `origen_e2e` antes de cada caso.
No se deben ejecutar contra una base compartida. Con `POSTGRES_PASSWORD` y
`SESSION_SECRET` definidos, elegir un nombre de proyecto Compose que no esté
en uso y ejecutar:

```bash
docker compose -p origen-e2e -f docker-compose.test.yml up -d --build --wait
docker compose -p origen-e2e -f docker-compose.test.yml exec app-test npm run test:e2e
docker compose -p origen-e2e -f docker-compose.test.yml down
```

La configuración de prueba usa un volumen propio y habilita las operaciones
de preparación únicamente con `NODE_ENV=test`, `DB_NAME=origen_e2e` y
`E2E_ALLOW_RESET=true`. No habilitar esa combinación sobre datos reales. El
usuario de la aplicación no es superusuario; los permisos adicionales sobre
secuencias se aplican solamente al volumen de prueba recién creado.

> **La batería funcional** describe el comportamiento del negocio. Debe quedar
> **en verde antes de las correcciones y en verde después** (los helpers ya
> buscan el token anti-CSRF si existe, así que el token no los rompe).
>
> **La batería de seguridad** (`tests/seguridad*.test.ts`) es la que comprueba que
> las vulnerabilidades estén **solucionadas**: al principio falla casi entera,
> porque el proyecto es vulnerable a propósito. Cada test que falla dice **qué
> corregir y en qué archivo**. Es la **rúbrica automática** del práctico.

### Correr la checklist de seguridad

```bash
docker compose exec app npm run check:security
```

Devuelve **1** mientras queden controles críticos sin cubrir. Es el **análisis
estático** que complementa a la batería: mira el código, no ejecuta ataques.
El objetivo es que termine en `✔` sin que se rompan los tests.

---

## 2. Usuarios de prueba

| Usuario | Contraseña | Rol | Qué sirve para |
|---|---|---|---|
| `admin` | `admin` | admin | Credencial **por defecto** (falla de configuración) |
| `valentina` | `origen2024` | admin | La dueña del negocio |
| `barista` | `cafe123` | barista | Usuario legítimo no administrador |
| `mozo` | `mozo123` | mozo | Personal de sala |
| `cliente` | `cliente` | cliente | Para probar la **escalada de privilegios** |

Al completarse la inicialización de la base, la aplicación almacena hashes
bcrypt y migra los valores previos en texto plano. Las credenciales de ejemplo
son públicas y solo deben usarse en un entorno de prueba aislado, nunca en
producción.

---

## 3. Estructura

```
cafeteria-origen/
├── docker-compose.yml          # app + base de datos, red propia (10.89.0.0/24)
├── Dockerfile
├── tsconfig.json               # configuración de TypeScript
├── docker/initdb/              # esquema SQL + usuario de mínimos privilegios
├── src/
│   ├── server.ts               # arranque
│   ├── app.ts                  # Express, middlewares, rutas
│   ├── config.ts               # configuración  ← secretos hardcodeados (falla)
│   ├── db.ts                   # pool de PostgreSQL
│   ├── catalogo.ts             # catálogo y cálculo de precios
│   ├── inicializar.ts          # carga inicial de datos
│   ├── tipos.ts                # tipos compartidos (filas de la base, sesión)
│   ├── middleware/             # sesión, auth, errores
│   ├── services/               # lógica de negocio  ← inyecciones SQL
│   ├── routes/                 # endpoints REST
│   └── public/                 # el sitio web (HTML + CSS + JS)
├── tests/                      # tests funcionales (npm test)
│   ├── productos.test.ts
│   ├── pedidos.test.ts
│   ├── auth.test.ts
│   ├── reportes.test.ts
│   ├── seguridad.test.ts            # batería de seguridad (npm run test:seguridad)
│   ├── seguridad-login.test.ts      # (aislada: usa el rate limiter)
│   └── seguridad-fuerza-bruta.test.ts
└── scripts/check-security.ts   # checklist de seguridad (npm run check:security)
```

---

## 4. API final

Toda la API de negocio se sirve por **`POST /graphql`** (esquema completo en
[`src/graphql/schema.graphql`](src/graphql/schema.graphql)). Las rutas REST
funcionales del TP4 fueron retiradas; únicamente permanecen las dos excepciones
previstas en el enunciado:

| Método | Ruta | Descripción |
|---|---|---|
| `POST` | `/graphql` | Único endpoint GraphQL (catálogo, pedidos, cola, reseñas, sesión, administración y bootstrap `tokenCsrf`) |
| `GET` | `/api/salud` | Healthcheck de Docker |
| `POST` | `/api/admin/imagenes` | Subida de imágenes del panel (sesión, rol `ADMIN`, CSRF, validación de extensión/magic numbers y 700 KB máx.) |

Para mutaciones GraphQL y subida de imágenes, obtener el token CSRF con
`query TokenCsrf { tokenCsrf }` en `POST /graphql` y enviarlo en la cabecera
`X-CSRF-Token`, conservando las cookies. Después de iniciar o cerrar sesión,
obtener un token nuevo. El módulo cliente único `src/public/js/graphql.js` lo
gestiona automáticamente.

### Reglas de negocio

`total de un pedido = Σ (calcularPrecio(producto) × cantidad)`
`calcularPrecio = gramos × precioPorGramo + precioBase`

Precio por gramo: Brasil 140 · Colombia 180 · Etiopía 240.
Precio base: espresso 2500 · filtrado 3200 · muffin 2500 · torta 4200.

El catálogo son **20 productos**: 9 espressos + 9 filtrados + 2 de pastelería.

---

## 5. Las fallas que hay que encontrar

Están alineadas con las planillas de seguridad del apunte y con OWASP Top 10.
La tabla es un resumen; el **inventario detallado con archivo y línea** está en
[`VULNERABILIDADES.md`](VULNERABILIDADES.md).

| # | Falla | Dónde | Control del checklist |
|---|---|---|---|
| 1 | **Inyección SQL** en el login | `services/usuarios.service.ts` | SQLI-01/02 |
| 2 | **Inyección SQL** en los filtros del catálogo | `services/catalogo.service.ts` | SQLI-01/02 |
| 3 | **Inyección SQL** en el filtro por mesa | `services/pedidos.service.ts` | SQLI-01/02 |
| 4 | **Inyección SQL** en el reporte por origen | `services/reportes.service.ts` | SQLI-01/02 |
| 5 | **XSS reflejado** en el buscador y en los mensajes de error | `public/js/app.js`, `routes/` | XSS-01/02 |
| 6 | **XSS almacenado** en las reseñas | `public/js/app.js` | XSS-01/02 |
| 7 | **XSS de DOM** en el panel | `public/js/admin.js` | XSS-01 |
| 8 | **CSRF** en todos los formularios que cambian estado | `routes/` | CSRF-01/02 |
| 9 | **Validación débil**: cantidades negativas, sin límites | `services/pedidos.service.ts` | VAL-01/02/03 |
| 10 | **Subida de archivos sin restricciones** (ni extensión, ni MIME, ni tamaño) | `routes/admin.routes.ts` | VAL-04/05 |
| 11 | **Contraseñas en texto plano** | `services/usuarios.service.ts`, `inicializar.ts` | AUTH-01/02/03 |
| 12 | **Sin protección contra fuerza bruta** | `routes/auth.routes.ts` | AUTH-04 |
| 13 | **Cookie de sesión sin HttpOnly/Secure/SameSite** | `middleware/sesion.ts` | AUTH-05/06 |
| 14 | **ID de sesión predecible** (contador) | `middleware/sesion.ts` | AUTH-07/08 |
| 15 | **Sesiones que nunca expiran** | `middleware/sesion.ts` | AUTH-09/10 |
| 16 | **Logout que no invalida la sesión en el servidor** | `routes/auth.routes.ts` | AUTH-11 |
| 17 | **Enumeración de usuarios** en el login | `routes/auth.routes.ts` | AUTH-12 |
| 18 | **Autorización ausente**: cualquier usuario entra al panel | `routes/admin.routes.ts` | AUTH-14 |
| 19 | **Escalada de privilegios**: cualquiera se cambia el rol a admin | `routes/admin.routes.ts` | AUTH-15 |
| 20 | **Inyección de comandos** en "probar conexión" | `routes/admin.routes.ts` | CMD-01/02/03 |
| 21 | **Exposición de secretos** por `/api/_diagnostico` | `routes/debug.routes.ts` | CFG-03/04 |
| 22 | **Stack traces al cliente** | `middleware/errores.ts` | VAL-06 |
| 23 | **Sin cabeceras de seguridad** (helmet, CSP) | `app.ts` | XSS-03 / CFG-01 |
| 24 | **Base de datos sin contraseña y con el superusuario** | `docker-compose.yml` | SQLI-03/05 |

Los detalle de cada falla, cómo observarlas **sin automatizar** y cómo
corregirlas están en:

- **[`VULNERABILIDADES.md`](VULNERABILIDADES.md)** — **catálogo completo** con la
  ubicación exacta (archivo y línea) de las 28 fallas, por qué ocurre cada una,
  cómo se observa a mano y qué control del checklist cubre.
- **[`GUIA-PRACTICA.md`](GUIA-PRACTICA.md)** — para los alumnos.


Cada falla de la tabla tiene además **un test que la detecta** en
`npm run test:seguridad`. El mapeo falla → test está en
[`VULNERABILIDADES.md`](VULNERABILIDADES.md) (columna *Test que la detecta*).

---

## 6. Reglas de la práctica

El apunte es explícito: **se observa y se defiende, no se automatiza**.

- Todo se hace **contra la instalación local** (`localhost`). Nunca contra sistemas ajenos.
- **No se escriben scripts que automatiquen ataques** (ni de fuerza bruta, ni de CSRF).
  La observación es manual, desde la interfaz.
- Cada práctica va acompañada de una **reflexión**: ¿qué habría que cambiar en un
  proyecto real para que esto no pasara?

---

## 7. Entregables del alumno

Copiar el link del repositorio en [`Documento de Google Sheet`](https://docs.google.com/spreadsheets/d/1pDqMmQXn5BgECrv8xF_jXD2uE_Iyz9xq38HmnOxnvBU/edit?gid=0#gid=0)
