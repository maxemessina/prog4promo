# 03 - Precision del precio de dominio

## ADDED Requirements

### Requirement: Calculo decimal compartido

La unica regla de precio del dominio MUST calcular exactamente los componentes
decimales admitidos, sin redondeo ni perdida por punto flotante antes de
comprobar representabilidad. Los consumidores MUST reutilizar esa regla.
El contrato REST existente MUST seguir pudiendo procesar precios fraccionarios
durante la transicion; no se alteran datos historicos automaticamente.

#### Scenario: CA-4 Componentes decimales con precio entero
- **GIVEN** base `0.03`, tres gramos y precio por gramo `0.99`
- **WHEN** se calcula el precio y se expone por GraphQL
- **THEN** el resultado es exactamente `3`, sin error de serializacion.

#### Scenario: CA-5 Precio fraccionario y fuera de rango
- **GIVEN** un producto cuyo precio exacto es fraccionario o supera 2147483647
- **WHEN** se valida para una nueva escritura de producto o pedido GraphQL
- **THEN** se rechaza con `BAD_USER_INPUT` sin redondear ni persistir cambios.

#### Scenario: CA-6 Compatibilidad del dominio existente
- **GIVEN** componentes validos con resultado fraccionario
- **WHEN** el consumidor REST existente calcula el precio durante la transicion
- **THEN** conserva el valor fraccionario sin redondearlo a un entero.
