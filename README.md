# ☕ Cafetería Origen — proyecto didáctico de Ciberseguridad

> Sitio web + API de una cafetería de especialidad **deliberadamente vulnerable**,
> para el práctico de **Redes y Seguridad (Programación IV)**.
>
> La historia es la de **Valentina**, que abrió una cafetería de especialidad y
> necesita ordenar los pedidos que hoy anota en un cuaderno.

El proyecto **funciona**: la web anda, la API responde, los pedidos se calculan
y los tests pasan. Sobre esa base hay **fallas de seguridad reales** (OWASP Top 10)
que los alumnos tienen que encontrar, observar, explicar y corregir.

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

`POST /graphql` esta en migracion: el SDL contiene las operaciones ya
implementadas y siguen pendientes otras funcionalidades y controles. No usar
esta version en produccion.
Cada solicitud usa la sesion vigente del TP4 en su propio contexto; sin una
sesion valida, el contexto contiene `sesion: null`.
Los errores internos de GraphQL devuelven un mensaje generico y se registran
sin detalles sensibles; los controles de seguridad restantes siguen pendientes.
La sintaxis, validacion y variables invalidas de GraphQL responden con
`BAD_USER_INPUT` y un mensaje en castellano.
Los resolvers de `Query` y `Mutation` estan separados en `src/graphql/resolvers/`;
las operaciones pendientes se incorporan en sus respectivos tickets.

Las consultas administrativas `resumenVentasAdmin` y `ventasVariedadAdmin`
requieren ADMIN. La segunda pagina por `despuesProductoId` y acepta limites de
1 a 100; sus importes y cantidades se devuelven como texto decimal exacto.
El panel ya usa GraphQL para esos reportes, el cambio de contraseña propia y
el diagnóstico administrativo. Consulta todas las páginas de ventas y muestra
los importes sin convertirlos a punto flotante. La gestión de productos y el
endpoint REST del token CSRF siguen disponibles durante la migración. El
cliente compartido obtiene el token mediante `tokenCsrf` para mutaciones y
subida de imágenes, y serializa estas operaciones para evitar reutilizar un
token de un contexto de sesión anterior.

Al modificar el SDL, ejecutar `npm run codegen` para regenerar los tipos de
resolvers en `src/graphql/generated/resolvers-types.ts`; no editar ese archivo
a mano. El plugin local usa el generador oficial y reemplaza los `any` de sus
tipos auxiliares de suscripcion por `unknown`; si el plugin de resolvers produce
`any` en otras declaraciones, la generacion falla. Verificar con
`npm run typecheck` y `npm run test:graphql:infra`.
Para ejecutar todas las pruebas GraphQL actuales y la compatibilidad del
middleware CSRF, usar `npm run test:graphql`. Estas pruebas usan datos aislados
y no requieren escribir en una base de datos.
La documentacion del TP4 de abajo describe la base REST existente.

---

## 1. Levantar el proyecto

Requisitos: **Docker Desktop** (o Docker Engine + Compose v2).

```bash
cd cafeteria-origen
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

| Comando | Qué mide | Al empezar | Al terminar |
|---|---|---|---|
| `npm test` | **Funcional**: el negocio (catálogo, pedidos, login, reportes) | ✔ en verde | ✔ en verde |
| `npm run test:seguridad` | **Seguridad**: comprueba que las fallas estén corregidas | ✘ en rojo | ✔ en verde |
| `npm run test:graphql` | Infraestructura y seguridad GraphQL actuales | — | — |
| `npm run test:todo` | Las dos baterías y las pruebas GraphQL actuales | — | — |

```bash
docker compose -p origen-e2e -f docker-compose.test.yml exec app-test npm test
docker compose -p origen-e2e -f docker-compose.test.yml exec app-test npm run test:seguridad
docker compose -p origen-e2e -f docker-compose.test.yml exec app-test npm run test:graphql
docker compose -p origen-e2e -f docker-compose.test.yml exec app-test npm run test:todo
```

Las baterias funcional y de seguridad escriben en la base configurada. Ejecutar
`npm test`, `npm run test:seguridad` y `npm run test:todo` solo con una base de
prueba aislada y despues de verificar su destino.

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

Las contraseñas están en **texto plano** en la base (falla intencional).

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

## 4. API

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/productos?tipo=&variedad=&q=` | Catálogo con filtros |
| GET | `/api/productos/variedades` | Orígenes disponibles |
| GET | `/api/productos/:id` | Un producto |
| POST | `/api/pedidos` | Crear pedido (devuelve el total) |
| GET | `/api/pedidos?mesa=` | Pedidos de todas las mesas |
| GET | `/api/pedidos/:id` | Pedido con sus items |
| PATCH | `/api/pedidos/:id/estado` | Cambiar estado |
| GET | `/api/reportes/facturacion` | Total facturado |
| GET | `/api/reportes/cantidad-vendida` | Unidades por tipo |
| GET | `/api/reportes/mas-vendido` | Producto más vendido |
| GET | `/api/reportes/ticket-promedio` | Ticket promedio |
| GET | `/api/reportes/ventas-por-variedad?variedad=` | Ventas por origen |
| GET | `/api/comentarios` · POST `/api/comentarios` | Reseñas |
| POST | `/api/auth/login` · `/api/auth/logout` · GET `/api/auth/yo` | Sesión |
| — | `/api/admin/*` | Panel (usuarios, productos, conexión, subida de archivos) |
| GET | `/api/_diagnostico` | Diagnóstico del servidor |

Para las solicitudes POST, PUT, PATCH y DELETE de la API, obtené un token con
`GET /api/csrf-token` y envialo en `X-CSRF-Token` o `_csrf`, conservando las
cookies. Después de iniciar o cerrar sesión, obtené un token nuevo. El sitio web
lo hace automáticamente.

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
