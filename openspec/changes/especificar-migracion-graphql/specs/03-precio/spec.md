# 03 - Precio de dominio

## Purpose

Conservar una unica regla de precio del dominio para API, pedidos y clientes.

### SDL y diseno

```graphql
type Producto { id: ID!, precio: Int! }
```

El resolver delega al dominio existente, sin SQL adicional ni formula propia.
Probar CA-1 y CA-2 en unitarios/resolvers y CA-3 en el formateador de errores.

La precision decimal y la compatibilidad con los consumidores existentes se
amplian en la propuesta `compatibilidad-precios-pedidos`, sujeta a revision y
aprobacion por separado antes de cambiar el comportamiento.

## ADDED Requirements

### Requirement: Precio calculado
El campo `precio` MUST obtenerse de `calcularPrecio()` y no recalcularse en cliente.

#### Scenario: CA-1 Expreso de Colombia
- **GIVEN** el expreso mediano de Colombia del catalogo
- **WHEN** se consulta su precio
- **THEN** devuelve 7360 pesos.

#### Scenario: CA-2 Una sola regla
- **GIVEN** un producto con gramos, precio por gramo y precio base
- **WHEN** se compara la respuesta con `calcularPrecio(producto)`
- **THEN** los valores coinciden y el cliente solo muestra el precio devuelto.

#### Scenario: CA-3 Error inesperado
- **GIVEN** un fallo interno al calcular precio
- **WHEN** se consulta el producto
- **THEN** se devuelve INTERNAL_SERVER_ERROR generico sin detalles internos.

