# 28 - Costo y paginacion

## Purpose

Acotar la carga de operaciones con multiples campos y listas antes de ejecutarlas.

### SDL y diseno

```graphql
type Query { productos(filtro: FiltroProductos, limit: Int = 20): [Producto!]! }
```

Es un fragmento de reemplazo, no un `extend` que duplica el campo. La misma
regla se aplica a `pedidos`, `resenas`, `usuarios`, `reportePorOrigen` y
`Mesa.pedidos`, ajustando el SDL. `Pedido.items` tiene un maximo intrinseco
de 20 por pedido. Propuesta para revision: cada campo cuesta 1; para una
lista, multiplicar el costo de sus hijos por el limite efectivo, sumando el
costo del propio campo. `seguridad.ts` calcula antes de resolver; Zod valida
limites. Tests de fronteras y multiplicacion para cada CA.

## ADDED Requirements

### Requirement: Presupuesto de complejidad
La API MUST acotar el costo y la cantidad solicitada en cada lista.

#### Scenario: CA-1 Presupuesto
- **GIVEN** operaciones con costo calculado bajo o igual a 5000 y superior a 5000
- **WHEN** se envian
- **THEN** la primera se admite y la segunda devuelve TOO_MANY_REQUESTS antes de ejecutar resolvers.

#### Scenario: CA-2 Limite de lista
- **GIVEN** una consulta de lista sin limite, con limite 100 o con limite 101
- **WHEN** se ejecuta
- **THEN** usa 20 por defecto, acepta hasta 100 y rechaza 101 con BAD_USER_INPUT.

#### Scenario: CA-3 Listas anidadas
- **GIVEN** una consulta con listas dentro de listas
- **WHEN** se calcula su costo
- **THEN** se multiplica el costo de cada subarbol por su limite efectivo y no se omiten fragmentos o alias.

