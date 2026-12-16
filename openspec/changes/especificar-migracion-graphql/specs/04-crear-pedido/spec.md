# 04 - Crear pedido

## Purpose

Crear pedidos con datos validados y totales calculados por el dominio existente.

### SDL y diseno

```graphql
input ItemPedidoInput { productoId: ID!, cantidad: Int! }
input NuevoPedidoInput { mesaId: Int, items: [ItemPedidoInput!]! }
type Mutation { crearPedido(input: NuevoPedidoInput!): Pedido! }
```

Zod valida, el resolver delega al servicio, y el servicio calcula y escribe
atomicamente con SQL parametrizado. El catalogo de mesas, clientes historicos
y conversion de estados requieren decision aprobada; ver `design.md`.
Tests: uno por CA, limites y transaccion, antes de implementar.

## ADDED Requirements

### Requirement: Alta de pedido
La mutacion MUST validar mesa y productos, aceptar 1 a 20 items y cantidades enteras de 1 a 20.

#### Scenario: CA-1 Pedido valido
- **GIVEN** mesa 4 existente, dos expresos medianos de Colombia y un muffin
- **WHEN** se crea el pedido
- **THEN** queda PENDIENTE y su total es 17220 pesos.

#### Scenario: CA-2 Retiro por barra
- **GIVEN** un pedido valido sin mesaId
- **WHEN** se crea
- **THEN** se guarda para retirar y su campo `mesa` es null.

#### Scenario: CA-3 Limites
- **GIVEN** cero o mas de 20 items, o cantidad no entera o fuera de 1 a 20
- **WHEN** se intenta crear el pedido
- **THEN** responde BAD_USER_INPUT y no persiste un pedido parcial.

#### Scenario: CA-4 Referencias invalidas
- **GIVEN** una mesa o producto inexistente
- **WHEN** se crea un pedido que lo referencia
- **THEN** responde BAD_USER_INPUT y no persiste cambios.

#### Scenario: CA-5 Fallo de escritura
- **GIVEN** un fallo inesperado despues de iniciar la escritura
- **WHEN** se crea el pedido
- **THEN** se revierte la transaccion y se informa INTERNAL_SERVER_ERROR generico.

