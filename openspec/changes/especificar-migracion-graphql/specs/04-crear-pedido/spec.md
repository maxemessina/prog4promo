# 04 - Crear pedido

## Purpose

Crear pedidos con datos validados, identidad derivada de la sesión y totales calculados por el dominio existente.

La propuesta `compatibilidad-precios-pedidos` agrega limites para precios,
subtotales y totales antes de escribir, y una ampliacion de almacenamiento.
Requiere revision y aprobacion por separado antes de cambiar el comportamiento.

## SDL y diseño

```graphql
input ItemPedidoInput { productoId: ID!, cantidad: Int! }
input NuevoPedidoInput { mesaId: Int, items: [ItemPedidoInput!]! }
type Mutation { crearPedido(input: NuevoPedidoInput!): Pedido! }
```

El resolver valida el input y la sesión; delega al servicio. El servicio valida referencias, calcula precios mediante `calcularPrecio` y persiste pedido e ítems en una única transacción con SQL parametrizado. El catálogo inicial adoptado para esta implementación contiene mesas 1 a 10 activas; `mesaId` omitido representa retiro por barra. Los valores históricos de mesa se conservan y solo se asocian cuando coinciden con el catálogo.

## ADDED Requirements

### Requirement: Alta de pedido

La mutación MUST aceptar entre 1 y 20 ítems. Cada cantidad MUST ser un entero entre 1 y 20 inclusive. Si se informa `mesaId`, MUST corresponder a una mesa existente y activa. Los productos MUST existir y estar disponibles según el catálogo. El cliente MUST derivarse de la sesión/contexto, nunca de un campo enviado por el cliente.

#### Scenario: CA-1 Pedido válido

- **GIVEN** una sesión autorizada, mesa 4 activa, dos expresos medianos de Colombia y un muffin válidos
- **WHEN** se crea el pedido
- **THEN** queda en estado GraphQL `PENDIENTE`
- **AND** el total es 17220 pesos, calculado por la lógica de negocio existente
- **AND** se persisten el pedido y sus ítems.

#### Scenario: CA-2 Retiro por barra

- **GIVEN** una sesión autorizada y un pedido válido sin `mesaId`
- **WHEN** se crea el pedido
- **THEN** se guarda sin asociación a mesa (`mesa_id = NULL`)
- **AND** el campo GraphQL `mesa` es `null`.

#### Scenario: CA-3 Límites inválidos

- **GIVEN** una lista vacía, más de 20 ítems, una cantidad no entera, menor que 1 o mayor que 20
- **WHEN** se intenta crear el pedido
- **THEN** responde `BAD_USER_INPUT`
- **AND** no persiste un pedido ni ítems parciales.

#### Scenario: CA-4 Referencias inválidas

- **GIVEN** una mesa inexistente o inactiva, o un producto inexistente/no disponible
- **WHEN** se crea un pedido que referencia ese dato
- **THEN** responde `BAD_USER_INPUT`
- **AND** no persiste cambios parciales.

#### Scenario: CA-5 Fallo de escritura

- **GIVEN** un fallo inesperado durante la escritura del pedido o cualquiera de sus ítems
- **WHEN** se crea el pedido
- **THEN** se revierte la transacción completa
- **AND** se informa `INTERNAL_SERVER_ERROR` genérico sin detalles internos.

#### Scenario: CA-6 Identidad del cliente

- **GIVEN** una sesión válida de un usuario autorizado para crear pedidos
- **WHEN** se crea un pedido
- **THEN** la identidad asociada se obtiene de la sesión/contexto
- **AND** no se acepta ni confía en una identidad de cliente enviada en el input.

## Estado de pedido

El valor persistido inicial `abierto` se expone como `PENDIENTE`. Los estados históricos no se reescriben durante la migración. Los detalles del mapeo y la compatibilidad se documentan en `design.md` y `decisiones.md`.
