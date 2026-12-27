# 04 - Rangos de pedidos y persistencia

## ADDED Requirements

### Requirement: Importes representables antes de escribir

La creacion GraphQL MUST calcular con precision exacta el precio unitario de
cada producto, cada subtotal y el total, y MUST comprobar que todos sean
enteros entre 0 y 2147483647 antes de insertar el pedido o sus items. Los
precios utilizados MUST provenir del servidor y permanecer consistentes
durante la transaccion. La persistencia MUST admitir cualquier precio
unitario permitido por el contrato.

#### Scenario: CA-7 Limite superior valido
- **GIVEN** un producto con base `1.00`, 22 gramos y precio por gramo `97612893.00`, cuyo precio exacto es 2147483647, y cantidad 1
- **WHEN** se crea el pedido en un esquema migrado
- **THEN** se persisten ese precio unitario y el total exacto, y la respuesta los representa correctamente.

#### Scenario: CA-8 Subtotal fuera de rango
- **GIVEN** un precio unitario representable y una cantidad cuyo producto supera 2147483647
- **WHEN** se crea el pedido
- **THEN** responde `BAD_USER_INPUT` antes de insertar el pedido o sus items.

#### Scenario: CA-9 Total fuera de rango
- **GIVEN** subtotales individuales representables cuya suma, incluidos items repetidos, supera 2147483647
- **WHEN** se crea el pedido
- **THEN** responde `BAD_USER_INPUT` antes de insertar el pedido o sus items.

#### Scenario: CA-10 Componentes invalidos o exactos
- **GIVEN** un producto existente con precio exacto fraccionario, negativo o superior a 2147483647, o uno cuyo precio entero requiere aritmetica decimal exacta
- **WHEN** se crea el pedido
- **THEN** se rechazan los importes invalidos con `BAD_USER_INPUT` sin escrituras y se acepta el importe entero valido sin redondeo.

#### Scenario: CA-11 Cambio de precio concurrente
- **GIVEN** una creacion de pedido y una edicion concurrente del precio del mismo producto
- **WHEN** ambas operaciones se ejecutan en PostgreSQL
- **THEN** el precio validado y el guardado en cada item del pedido coinciden y no se persiste un pedido parcialmente validado.

### Requirement: Ampliacion compatible del precio historico

La columna `pedido_items.precio_unitario` MUST admitir `NUMERIC(12,2)`.
La migracion MUST preservar exactamente valores existentes y cubrir tanto
instalaciones nuevas como bases previamente inicializadas. El rollback MUST
evitar truncar valores que no entren en el esquema anterior.

#### Scenario: CA-12 Migracion y rollback
- **GIVEN** una base existente con centavos historicos y otra con un precio mayor a 99999999.99 tras la ampliacion
- **WHEN** se prueba la migracion y su rollback en bases aisladas
- **THEN** los valores historicos se conservan exactamente y se impide reducir la columna si eso perderia informacion.
