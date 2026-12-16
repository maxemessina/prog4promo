# 30 - Autorizacion en campos

## Purpose

Evitar que las relaciones anidadas permitan acceder a datos de otros pedidos.

### SDL y diseno

```graphql
type Mesa { id: ID!, numero: Int!, pedidos(estado: EstadoPedido, limit: Int = 20): [Pedido!]! }
```

Resolver `Mesa.pedidos` verifica rol en contexto antes de invocar servicio o
loader por request. Respetar propagacion de nulls GraphQL en campos no nulos;
tests con cuatro contextos y cache para los CA.

## ADDED Requirements

### Requirement: Control por campo sensible
El resolver de cada campo sensible MUST comprobar sesion y rol aunque la raiz sea publica.

#### Scenario: CA-1 Anonimo o cliente
- **GIVEN** un pedido publico con mesa y una persona anonima o cliente
- **WHEN** solicita `pedido { mesa { pedidos { id } } }`
- **THEN** no obtiene la lista privada y recibe UNAUTHENTICATED o FORBIDDEN respectivamente.

#### Scenario: CA-2 Personal autorizado
- **GIVEN** una persona mozo, barista o admin
- **WHEN** solicita la misma relacion
- **THEN** puede obtener pedidos segun el filtro y rol definidos en `06-cola-barra`.

#### Scenario: CA-3 Cache aislada
- **GIVEN** una solicitud autorizada seguida de otra anonima
- **WHEN** ambas consultan la misma mesa
- **THEN** la segunda no reutiliza datos privados de la primera.

