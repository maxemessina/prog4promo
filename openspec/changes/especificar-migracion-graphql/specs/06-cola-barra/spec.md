# 06 - Cola de barra

## Purpose

Proteger la cola de pedidos y permitir unicamente transiciones de estado validas.

### SDL y diseno

```graphql
enum EstadoPedido { PENDIENTE EN_PREPARACION LISTO ENTREGADO CANCELADO }
type Query { pedidos(mesaId: Int, estado: EstadoPedido): [Pedido!]! }
type Mutation { cambiarEstadoPedido(id: ID!, estado: EstadoPedido!): Pedido! }
```

Resolver valida con Zod y comprueba rol; servicio verifica transicion de forma
atomica para evitar carreras. Estado historico requiere plan aprobado. Tests
unitarios de cada arista y resolvers con cuatro contextos.

## ADDED Requirements

### Requirement: Acceso a cola y transiciones
La cola MUST restringirse a personal y los cambios de estado a barista o admin.

#### Scenario: CA-1 Roles de consulta
- **GIVEN** usuarios anonimo, cliente, mozo, barista y admin
- **WHEN** consultan `pedidos`
- **THEN** solo mozo, barista y admin acceden; anonimo recibe UNAUTHENTICATED y cliente FORBIDDEN.

#### Scenario: CA-2 Filtros y cola
- **GIVEN** pedidos con distintas mesas y estados
- **WHEN** el personal consulta con filtros de mesa y/o estado
- **THEN** solo se devuelven coincidencias.

#### Scenario: CA-3 Transiciones validas
- **GIVEN** barista o admin y un pedido existente
- **WHEN** cambia PENDIENTE a EN_PREPARACION, luego a LISTO y luego a ENTREGADO, o cancela desde PENDIENTE
- **THEN** se persiste el nuevo estado correspondiente.

#### Scenario: CA-4 Transicion o rol invalido
- **GIVEN** una transicion distinta de las permitidas o un rol sin permiso
- **WHEN** se intenta cambiar el estado
- **THEN** devuelve BAD_USER_INPUT para transicion, UNAUTHENTICATED sin sesion o FORBIDDEN con rol insuficiente; no modifica el pedido.

#### Scenario: CA-5 Pedido faltante
- **GIVEN** un ID valido inexistente y un admin
- **WHEN** intenta cambiar estado
- **THEN** responde NOT_FOUND.

