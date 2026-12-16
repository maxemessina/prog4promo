# 10 - Carga eficiente de relaciones

## Purpose

Evitar una consulta SQL por cada item al resolver pedidos, productos y mesas.

### SDL y diseno

```graphql
type Mesa { id: ID!, numero: Int!, pedidos(estado: EstadoPedido): [Pedido!]! }
type Pedido { mesa: Mesa, items: [ItemPedido!]! }
type ItemPedido { producto: Producto!, cantidad: Int!, subtotal: Int! }
```

`loaders.ts` crea DataLoader por request, con consultas agrupadas
parametrizadas; `contexto.ts` los transporta y los resolvers sensibles
controlan rol. Fallos inesperados usan INTERNAL_SERVER_ERROR generico.
Tests: conteo SQL CA-1, orden CA-2 y aislamiento/autorizacion CA-3.

## ADDED Requirements

### Requirement: Carga agrupada por solicitud
Las relaciones MUST resolverse sin crecimiento lineal de consultas SQL por item.

#### Scenario: CA-1 Conteo de consultas
- **GIVEN** un usuario autorizado y conjuntos de 1 y 20 pedidos con items y mesas
- **WHEN** solicita las mismas relaciones en cada conjunto
- **THEN** el test cuenta como maximo 4 consultas SQL de datos en cada caso, excluidas sesion y preparacion, y el conteo no crece por pedido o item.

#### Scenario: CA-2 Correspondencia de claves
- **GIVEN** varias claves repetidas o ausentes
- **WHEN** un loader agrupa la carga
- **THEN** devuelve cada resultado correspondiente en el orden de las claves y representa los faltantes segun la nulabilidad del SDL.

#### Scenario: CA-3 Aislamiento
- **GIVEN** dos solicitudes con usuarios diferentes
- **WHEN** consultan las mismas entidades
- **THEN** no comparten cache ni eluden autorizacion.

