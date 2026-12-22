# 06 - Cola de barra

## Purpose

Proteger la cola de pedidos, permitir únicamente transiciones de estado válidas y ofrecer al personal autorizado una interfaz para gestionar los pedidos de manera eficiente.

### SDL y diseño

```graphql
enum EstadoPedido { PENDIENTE EN_PREPARACION LISTO ENTREGADO CANCELADO }

type Query {
  pedidos(mesaId: Int, estado: EstadoPedido, limit: Int = 20): [Pedido!]!
  colaBarra: [Pedido!]!
}

type Mutation {
  cambiarEstadoPedido(id: ID!, estado: EstadoPedido!): Pedido!
}
```

Resolver valida con Zod y comprueba rol; servicio verifica la transición de forma atómica para evitar carreras. Estado histórico requiere plan aprobado.

La interfaz de barra debe utilizar una única operación GraphQL nombrada para recuperar los pedidos pendientes y en preparación, incluyendo sus productos, cantidades, total y mesa correspondiente o indicación «Sin mesa» cuando el pedido no tenga una mesa asociada. No debe realizar consultas individuales por pedido, producto o mesa.

La interfaz debe utilizar exclusivamente el cliente compartido `src/public/js/graphql.js` para las operaciones GraphQL. No debe realizar llamadas directas con `fetch`.

## ADDED Requirements

### Requirement: Acceso a cola y transiciones

La cola de barra MUST restringirse a usuarios con rol BARISTA o ADMIN. Los cambios de estado MUST estar autorizados en el servidor y limitarse a los roles BARISTA y ADMIN.

#### Scenario: CA-1 Roles de consulta de cola

- **GIVEN** usuarios anónimo, cliente, mozo, barista y admin
- **WHEN** consultan la cola de barra mediante GraphQL
- **THEN** solo barista y admin acceden; el usuario anónimo recibe UNAUTHENTICATED y cliente o mozo reciben FORBIDDEN.

#### Scenario: CA-2 Filtros de pedidos

- **GIVEN** pedidos con distintas mesas y estados
- **WHEN** un usuario autorizado consulta `pedidos` con filtros de mesa y/o estado
- **THEN** solo se devuelven los pedidos coincidentes, manteniendo los permisos y el comportamiento existentes de la consulta.

#### Scenario: CA-3 Transiciones válidas

- **GIVEN** barista o admin y un pedido existente
- **WHEN** cambia PENDIENTE a EN_PREPARACION, luego a LISTO y luego a ENTREGADO, o cancela desde PENDIENTE
- **THEN** se persiste el nuevo estado correspondiente.

#### Scenario: CA-4 Transición o rol inválido

- **GIVEN** una transición distinta de las permitidas o un rol sin permiso
- **WHEN** se intenta cambiar el estado
- **THEN** devuelve BAD_USER_INPUT para transición inválida, UNAUTHENTICATED sin sesión o FORBIDDEN con rol insuficiente; no modifica el pedido.

#### Scenario: CA-5 Pedido faltante

- **GIVEN** un ID válido inexistente y un admin
- **WHEN** intenta cambiar estado
- **THEN** responde NOT_FOUND.

### Requirement: Consulta eficiente de la cola de barra

La interfaz MUST obtener los pedidos pendientes y en preparación mediante una única operación GraphQL nombrada, incluyendo los datos necesarios para mostrarlos sin consultas adicionales por pedido o producto.

#### Scenario: CA-6 Consulta completa de pedidos

- **GIVEN** pedidos en estado PENDIENTE y EN_PREPARACION
- **WHEN** un barista o admin ejecuta la consulta de la cola
- **THEN** obtiene ambos estados con los productos, cantidades, total y mesa correspondiente o indicación de que el pedido no tiene mesa asociada («Sin mesa») en una sola operación GraphQL.

#### Scenario: CA-7 Exclusión de pedidos que no están en preparación

- **GIVEN** pedidos en distintos estados
- **WHEN** se consulta la cola de barra
- **THEN** solo aparecen pedidos PENDIENTE y EN_PREPARACION; no aparecen pedidos LISTO, ENTREGADO o CANCELADO.

### Requirement: Actualización automática de la cola

La interfaz MUST actualizar periódicamente los pedidos mediante GraphQL, sin recargar la página.

#### Scenario: CA-8 Actualización periódica

- **GIVEN** la pantalla de barra abierta y un usuario autorizado
- **WHEN** transcurren 10 segundos
- **THEN** se vuelve a consultar la cola mediante la operación GraphQL y se actualiza la información visible sin recargar la página.

### Requirement: Gestión de pedidos desde la interfaz

La interfaz MUST permitir avanzar los pedidos únicamente mediante la mutación `cambiarEstadoPedido` y reflejar los cambios solo cuando el servidor confirme la operación.

#### Scenario: CA-9 Avance de pedido

- **GIVEN** un pedido PENDIENTE visible en la cola
- **WHEN** el barista o admin solicita prepararlo
- **THEN** se ejecuta `cambiarEstadoPedido` para pasar a EN_PREPARACION y la interfaz refleja el nuevo estado únicamente si la operación fue exitosa.

#### Scenario: CA-10 Transición inválida desde la interfaz

- **GIVEN** un pedido cuyo estado no admite la transición solicitada
- **WHEN** el usuario intenta avanzar su estado
- **THEN** se muestra el error devuelto por GraphQL y la interfaz conserva el estado real del pedido, sin mostrar un cambio que el servidor rechazó.

### Requirement: Manejo de errores GraphQL

La interfaz MUST detectar y mostrar errores GraphQL incluso cuando la respuesta HTTP tenga estado 200. Los mensajes deben insertarse de forma segura utilizando `textContent` y los errores no deben provocar la pérdida del estado de interacción.

#### Scenario: CA-11 Error GraphQL con HTTP 200

- **GIVEN** una operación GraphQL que responde HTTP 200 e incluye errores en `errors`
- **WHEN** la interfaz procesa la respuesta
- **THEN** detecta el error y lo muestra al usuario sin tratar la operación como exitosa.

#### Scenario: CA-12 Conservación de selección ante errores

- **GIVEN** un pedido seleccionado y una acción en curso
- **WHEN** la consulta o mutación devuelve un error GraphQL
- **THEN** la interfaz conserva la selección y el contexto de la acción, muestra el error y no altera visualmente el estado confirmado del pedido.

#### Scenario: CA-13 Inserción segura de errores

- **GIVEN** un mensaje de error GraphQL que contiene texto que podría interpretarse como HTML
- **WHEN** se muestra el mensaje en la interfaz
- **THEN** se inserta como texto mediante `textContent`, sin interpretar ni ejecutar contenido HTML.

### Requirement: Protección de la interfaz de barra

La interfaz MUST restringir la visualización y las acciones de gestión a los roles BARISTA y ADMIN, sin depender exclusivamente de controles visuales.

#### Scenario: CA-14 Acceso visual según rol

- **GIVEN** un usuario sin rol BARISTA o ADMIN
- **WHEN** intenta acceder a `barra.html`
- **THEN** no puede utilizar la cola ni ejecutar acciones de gestión.

#### Scenario: CA-15 Protección del servidor

- **GIVEN** un usuario anónimo, cliente o mozo
- **WHEN** intenta consultar la cola o ejecutar una mutación de cambio de estado directamente mediante GraphQL
- **THEN** el servidor rechaza la operación con UNAUTHENTICATED o FORBIDDEN según corresponda, sin modificar los pedidos.

## Testing

Los tests MUST cubrir:

- Los permisos de consulta y mutación para los distintos roles.
- Los filtros de pedidos por mesa y estado.
- Cada transición válida y cada transición inválida.
- La respuesta NOT_FOUND para pedidos inexistentes.
- La consulta completa de la cola mediante una única operación GraphQL.
- La actualización periódica cada 10 segundos.
- La detección de errores GraphQL con HTTP 200.
- La conservación de selección y contexto ante errores.
- La inserción segura de mensajes mediante `textContent`.
- La protección de la interfaz y de las operaciones en el servidor.

Los tests de cada criterio de aceptación MUST seguir el proceso RED-GREEN: primero se escribe el test, se verifica que falle por el comportamiento esperado y luego se implementa el cambio mínimo para hacerlo pasar. No se deben modificar las expectativas para forzar un resultado exitoso.