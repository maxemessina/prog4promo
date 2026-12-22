# 02 - Catalogo

## Purpose

Permitir consultar productos y filtrarlos sin perder los controles SQL del TP4.

### SDL y diseno

```graphql
input FiltroProductos { tipo: TipoProducto, origen: String, texto: String, precioMax: Int }
type Query { productos(filtro: FiltroProductos): [Producto!]!, producto(id: ID!): Producto }
```

Resolver delgado valida el filtro y delega en catalogo.service; SQL y filtros
deben parametrizarse. El precio procede de `03-precio`. Probar CA-1 a CA-4
con `executeOperation` y verificar parametros en el servicio.

## ADDED Requirements

### Requirement: Consulta y filtrado
El catalogo MUST admitir filtros opcionales combinables y consulta por ID.

#### Scenario: CA-1 Filtros combinados
- **GIVEN** productos de distintos tipos, origenes, nombres y precios
- **WHEN** se consulta `productos` con tipo, origen, texto y precioMax
- **THEN** solo devuelve coincidencias con precio menor o igual al maximo.

#### Scenario: CA-2 Entrada segura
- **GIVEN** texto de filtro con caracteres especiales
- **WHEN** se consulta el catalogo
- **THEN** el texto se trata como dato en parametros SQL y no modifica la consulta.

#### Scenario: CA-3 Producto ausente
- **GIVEN** un identificador de producto valido inexistente
- **WHEN** se consulta `producto`
- **THEN** el campo devuelve null sin error NOT_FOUND.

#### Scenario: CA-4 Filtro invalido
- **GIVEN** un filtro que no cumple el contrato o un ID mal formado
- **WHEN** se ejecuta la consulta
- **THEN** se rechaza con BAD_USER_INPUT y mensaje seguro.

