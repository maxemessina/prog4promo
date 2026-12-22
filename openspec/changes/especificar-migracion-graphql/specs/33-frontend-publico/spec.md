# 33 - Frontend público

## Purpose

Migrar el sitio público de Cafetería Origen a GraphQL, conservando el catálogo, el carrito, los pedidos y las reseñas.

### Diseño y alcance

El frontend público centraliza las operaciones en `public/js/graphql.js`, mediante `consultar(operacion, variables)`. Las pantallas no realizan solicitudes directas al servidor. Se conservan la persistencia del carrito en `localStorage` y la presentación segura de contenido. Las operaciones respetan el SDL y los servicios existentes. Las diferencias entre los formularios actuales y el contrato GraphQL requieren decisión aprobada antes de implementar.

## ADDED Requirements

### Requirement: Cliente GraphQL único

El frontend público MUST centralizar las solicitudes GraphQL en un único cliente.

#### Scenario: CA-1 Operaciones centralizadas
- **GIVEN** una pantalla necesita consultar o modificar datos
- **WHEN** ejecuta una operación
- **THEN** utiliza `consultar(operacion, variables)` con operaciones nombradas, variables y manejo centralizado de errores y CSRF.

#### Scenario: CA-2 Sin solicitudes directas
- **GIVEN** cualquier módulo del frontend público
- **WHEN** necesita comunicarse con el servidor
- **THEN** utiliza el cliente único y no implementa solicitudes HTTP propias.

### Requirement: Catálogo público

El frontend MUST consultar productos mediante GraphQL y conservar los filtros disponibles.

#### Scenario: CA-3 Carga y filtros
- **GIVEN** existen productos registrados
- **WHEN** se carga el catálogo o se aplican filtros de tipo, variedad, búsqueda o precio
- **THEN** consulta `productos` con los filtros compatibles con `FiltroProductos` y muestra los resultados correspondientes, solicitando solo los campos necesarios.

#### Scenario: CA-4 Catálogo vacío o error
- **GIVEN** la consulta no devuelve productos o falla
- **WHEN** se procesa la respuesta
- **THEN** muestra un estado vacío o un mensaje de error, sin confundir ambos resultados.

### Requirement: Carrito de compras

El frontend MUST conservar el funcionamiento del carrito y su persistencia local.

#### Scenario: CA-5 Administración y persistencia
- **GIVEN** el usuario agrega, modifica o elimina productos
- **WHEN** cambia el contenido del carrito o recarga la página
- **THEN** actualiza cantidades, subtotales y total, y conserva el estado mediante `localStorage` con la clave `origen.carrito`.

### Requirement: Creación de pedidos

El frontend MUST crear pedidos mediante la mutación `crearPedido`, respetando `NuevoPedidoInput`.

#### Scenario: CA-6 Pedido válido
- **GIVEN** el carrito contiene productos y se completaron los datos requeridos
- **WHEN** el usuario confirma el pedido
- **THEN** envía `mesaId` e ítems mediante GraphQL y muestra la confirmación con los datos devueltos.

#### Scenario: CA-7 Error o carrito vacío
- **GIVEN** el carrito está vacío o la operación devuelve un error
- **WHEN** el usuario intenta confirmar o el servidor rechaza el pedido
- **THEN** impide el envío si no hay productos, informa el error y conserva el carrito ante fallos.

#### Scenario: CA-8 Pedido exitoso
- **GIVEN** el servidor confirma la creación
- **WHEN** el frontend recibe la respuesta
- **THEN** informa el resultado y vacía el carrito y su persistencia.

### Requirement: Consulta y publicación de reseñas

El frontend MUST consultar y publicar reseñas mediante GraphQL, respetando la autenticación y validaciones del contrato.

#### Scenario: CA-9 Consulta de reseñas
- **GIVEN** existen reseñas o la lista está vacía
- **WHEN** se carga la sección
- **THEN** consulta `resenas` y muestra los resultados o el estado vacío; el contenido se representa como texto, sin ejecutar HTML.

#### Scenario: CA-10 Publicación de reseña
- **GIVEN** el usuario cumple los requisitos de sesión y validación
- **WHEN** envía una reseña
- **THEN** ejecuta `crearResena` con texto y puntaje, informa el resultado y obtiene el autor de la sesión.

#### Scenario: CA-11 Error de publicación
- **GIVEN** falta autenticación o los datos no cumplen las validaciones
- **WHEN** GraphQL devuelve un error
- **THEN** informa el motivo sin mostrar una confirmación exitosa ni perder los datos ingresados.

### Requirement: Errores y estado de interfaz

El frontend MUST reconocer errores GraphQL y conservar el estado de la interfaz ante fallos.

#### Scenario: CA-12 Errores GraphQL
- **GIVEN** una respuesta contiene `errors`, incluso con HTTP 200, o presenta un error HTTP o de comunicación
- **WHEN** el cliente procesa la respuesta
- **THEN** reconoce la operación como fallida y comunica un mensaje legible.

#### Scenario: CA-13 Estado y mensajes seguros
- **GIVEN** una operación falla y existen datos ingresados o seleccionados
- **WHEN** se informa el error
- **THEN** conserva el estado correspondiente y muestra el mensaje como texto, sin interpretarlo como HTML.

## Decisiones pendientes de aprobación

- Definir si el nombre del cliente se conserva en el formulario de pedidos, ya que no está contemplado en `NuevoPedidoInput`.
- Confirmar el catálogo de mesas y el flujo de selección; respetar las decisiones aprobadas sobre pedidos históricos.
- Confirmar el comportamiento de publicación de reseñas para usuarios sin sesión, ya que `crearResena` requiere autenticación y obtiene el autor de la sesión.
- Acordar las validaciones del formulario de reseñas según los límites del contrato GraphQL.
- Confirmar la correspondencia entre el filtro actual de variedad y el campo `origen` de `FiltroProductos`.
