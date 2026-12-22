# 05 - Seguimiento publico

## Purpose

Permitir que una persona siga su pedido con el identificador, aun sin sesion.

### SDL y diseno

```graphql
type Query { pedido(id: ID!): Pedido }
type Pedido { id: ID!, estado: EstadoPedido!, items: [ItemPedido!]!, total: Int!, mesa: Mesa }
```

El resolver valida ID y delega al servicio parametrizado; loaders resuelven
relaciones sin N+1. `Mesa.pedidos` se protege por separado. Tests de resolver
para CA-1 a CA-3. El campo `pedido` es nullable en el SDL. Cuando el identificador es válido pero no existe un pedido, el resolver devuelve `null` para ese campo y agrega un error GraphQL con código `NOT_FOUND`.

## ADDED Requirements

### Requirement: Consulta por identificador
La consulta MUST permitir obtener estado, items y total sin iniciar sesion.

#### Scenario: CA-1 Consulta anonima
- **GIVEN** un pedido existente y un cliente sin sesion
- **WHEN** se consulta `pedido(id)` con sus campos
- **THEN** devuelve su estado, items y total.

#### Scenario: CA-2 Identificador inexistente
- **GIVEN** un ID valido que no corresponde a un pedido
- **WHEN** se consulta `pedido(id)`
- **THEN** el campo `pedido` devuelve null y la respuesta incluye un error GraphQL con código `NOT_FOUND`.
- **AND** no se revelan detalles internos de la base de datos.

#### Scenario: CA-3 ID inválido
- **GIVEN** un ID con formato inválido
- **WHEN** se consulta `pedido(id)`
- **THEN** devuelve un error GraphQL con código `BAD_USER_INPUT`, sin revelar detalles internos de la base de datos.

