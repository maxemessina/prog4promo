# 34 - Frontend de administración

## Purpose

Migrar el panel de administración de Cafetería Origen para utilizar GraphQL
en las operaciones de sesión y administración, conservando las funcionalidades
existentes, los controles de seguridad del TP4 y la excepción REST para la
subida de imágenes.

## Design

El frontend MUST utilizar el cliente compartido `public/js/graphql.js`
para ejecutar operaciones GraphQL.

Las operaciones de sesión definidas en la spec 08 son:

- `login(usuario, contrasena)`
- `yo`
- `logout`

Las operaciones administrativas definidas en la spec 09 son:

- `usuarios`
- `cambiarRol(usuarioId, rol)`
- `reportePorOrigen(desde, hasta)`
- `probarConexion(host)`

Las operaciones mutantes MUST conservar los controles CSRF del TP4:
cookie, origen permitido y token obtenido según la spec 36 `bootstrap-csrf`.

La subida de imágenes es la única operación REST de negocio permitida
en el panel y utiliza `POST /api/admin/imagenes`.

Las operaciones de pedidos, productos, resumen, estadísticas y cambio
de contraseña deberán coordinarse con las especificaciones y el SDL
correspondientes antes de implementar su migración.

## ADDED Requirements

### Requirement: Obtención compartida del token CSRF

El cliente compartido MUST obtener el token mediante la query `tokenCsrf`
por POST `/graphql`, tanto para mutaciones GraphQL como para la subida REST.
Ante cambios de sesión MUST renovar el token; ante una falla de obtención
MUST NOT enviar la operación protegida. Durante la migración
`GET /api/csrf-token` MUST permanecer disponible para consumidores pendientes
hasta cumplir las condiciones de retiro de la spec 37 `retiro-rest`.

#### Scenario: CA-20 Token para operaciones protegidas

- GIVEN una mutación GraphQL o subida de imagen del panel
- WHEN se prepara la operación
- THEN el cliente obtiene el token del contexto mediante `tokenCsrf` y lo envía con la cookie y el origen permitidos
- AND si no puede obtenerlo, no envía la operación y muestra un error seguro.

### Requirement: Sesión del panel

El frontend MUST utilizar las operaciones GraphQL de sesión definidas
en la spec 08 para iniciar sesión, recuperar la identidad y cerrar sesión.

#### Scenario: CA-1 Inicio de sesión

- GIVEN credenciales válidas
- WHEN el usuario inicia sesión
- THEN el frontend ejecuta la mutación `login`
- AND muestra el panel según el usuario autenticado.

#### Scenario: CA-2 Recuperación de sesión

- GIVEN una sesión existente mediante cookie
- WHEN se carga el panel
- THEN el frontend consulta `yo`
- AND recupera la identidad del usuario sin exponer información sensible.

#### Scenario: CA-3 Cierre de sesión

- GIVEN una sesión activa
- WHEN el usuario cierra sesión
- THEN el frontend ejecuta `logout`
- AND vuelve a la vista de inicio de sesión.

#### Scenario: CA-4 Credenciales inválidas

- GIVEN credenciales incorrectas
- WHEN se intenta iniciar sesión
- THEN se presenta un mensaje público seguro
- AND no se muestra información interna del servidor.

### Requirement: Operaciones administrativas mediante GraphQL

El frontend MUST utilizar las operaciones administrativas GraphQL
definidas en la spec 09 para usuarios, roles, reportes y prueba de conexión.

Las operaciones MUST utilizar nombres y variables, solicitando únicamente
los campos necesarios para cada vista.

#### Scenario: CA-5 Consulta de usuarios

- GIVEN un administrador autenticado
- WHEN accede a la sección de usuarios
- THEN el frontend consulta `usuarios`
- AND muestra los usuarios devueltos por el servidor.

#### Scenario: CA-6 Cambio de rol

- GIVEN un administrador autenticado
- WHEN modifica el rol de otro usuario
- THEN el frontend ejecuta `cambiarRol`
- AND actualiza la información según la respuesta del servidor.

#### Scenario: CA-7 Consulta de ventas por origen

- GIVEN un administrador autenticado
- WHEN consulta el reporte por origen
- THEN el frontend ejecuta `reportePorOrigen` con las fechas correspondientes
- AND muestra unidades y facturación por origen.

#### Scenario: CA-8 Prueba de conexión

- GIVEN un administrador autenticado
- WHEN prueba la conexión con un proveedor
- THEN el frontend ejecuta `probarConexion`
- AND muestra el resultado sin exponer información interna.

### Requirement: Autorización de las operaciones

El servidor MUST validar el rol ADMIN en cada resolver administrativo sensible.

El frontend MUST NOT considerar la ocultación de pestañas, botones o vistas
como un mecanismo de autorización.

#### Scenario: CA-9 Usuario sin permisos

- GIVEN un usuario anónimo o autenticado sin rol ADMIN
- WHEN intenta ejecutar una operación administrativa
- THEN el servidor rechaza la operación según las reglas de la spec 09
- AND el frontend muestra un mensaje seguro
- AND no presenta datos administrativos protegidos.

### Requirement: Manejo de errores GraphQL

El frontend MUST revisar los errores GraphQL incluso cuando la respuesta
HTTP tenga estado 200.

Los mensajes MUST insertarse mediante `textContent` y no mediante HTML
interpretado.

Ante un error, el frontend MUST conservar los valores ingresados
en los formularios.

#### Scenario: CA-10 Error GraphQL

- GIVEN un administrador que realiza una operación
- WHEN el servidor responde con errores GraphQL y HTTP 200
- THEN el frontend detecta el error
- AND presenta un mensaje seguro
- AND conserva los datos ingresados.

#### Scenario: CA-11 Error de modificación

- GIVEN un formulario administrativo completado
- WHEN falla la operación de guardado
- THEN los valores ingresados permanecen disponibles
- AND no se informa una modificación exitosa.

### Requirement: Subida de imágenes mediante REST

La subida de imágenes MUST realizarse mediante:

`POST /api/admin/imagenes`

El frontend MUST NOT enviar archivos mediante GraphQL.

La operación MUST conservar las validaciones de tamaño, tipo, MIME
y autorización establecidas para el endpoint en el TP4.

#### Scenario: CA-12 Subida válida

- GIVEN un administrador autenticado y un archivo permitido
- WHEN realiza la subida
- THEN el frontend envía el archivo al endpoint REST establecido
- AND informa el resultado de la operación.

#### Scenario: CA-13 Archivo inválido

- GIVEN un archivo que no cumple las validaciones
- WHEN se intenta subir
- THEN el servidor rechaza la operación
- AND el frontend muestra un mensaje seguro.

#### Scenario: CA-14 Subida sin autorización

- GIVEN un usuario sin permisos administrativos
- WHEN intenta subir una imagen
- THEN el servidor rechaza la operación.

### Requirement: Administración de productos

El panel MUST permitir crear, editar y eliminar productos mediante
operaciones GraphQL protegidas por autorización ADMIN.

Las operaciones MUST utilizar nombres y variables, solicitar únicamente
los campos necesarios y validar los errores devueltos por GraphQL.

#### Scenario: CA-15 Alta de producto

- GIVEN un administrador autenticado y los datos válidos de un producto
- WHEN guarda un producto nuevo
- THEN el frontend ejecuta la operación GraphQL correspondiente
- AND el producto aparece en el catálogo
- AND se informa el resultado de la operación.

#### Scenario: CA-16 Edición de producto

- GIVEN un administrador autenticado y un producto existente
- WHEN modifica sus datos y guarda los cambios
- THEN el frontend ejecuta la operación GraphQL correspondiente
- AND el catálogo refleja los datos actualizados.

#### Scenario: CA-17 Eliminación de producto

- GIVEN un administrador autenticado y un producto existente
- WHEN selecciona la acción para borrarlo
- THEN el frontend ejecuta la operación GraphQL correspondiente
- AND el producto deja de aparecer en el catálogo.

#### Scenario: CA-18 Error en operaciones de productos

- GIVEN un administrador que crea, edita o elimina un producto
- WHEN la operación GraphQL devuelve un error
- THEN el frontend muestra un mensaje seguro
- AND no informa una operación exitosa
- AND conserva los datos del formulario cuando corresponda.

### Requirement: Conservación de funcionalidades existentes

La migración MUST conservar las funcionalidades incluidas en el alcance
aprobado de la tarea.

Las operaciones de pedidos, productos, resumen, estadísticas y cambio
de contraseña MUST contar con sus operaciones y contratos definidos
antes de migrar su implementación.

#### Scenario: CA-19 Funcionalidades pendientes de contrato

- GIVEN una funcionalidad existente del panel sin operación GraphQL definida
- WHEN se prepara su migración
- THEN se identifica y documenta la operación requerida
- AND no se inventa ni implementa un contrato sin revisión y aprobación.