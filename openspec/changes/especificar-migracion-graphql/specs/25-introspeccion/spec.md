# 25 - Introspeccion en produccion

## Purpose

Reducir la exposicion del esquema administrativo en el entorno de produccion.

### SDL y diseno

Sin cambios al SDL funcional. Configurar Apollo segun entorno y probar por
HTTP ambos entornos en instancias aisladas. Probar `__schema` y `__type`,
tambien con alias y fragmentos; el rechazo no revela detalles internos.
`__typename` sigue disponible para operaciones normales. Las pruebas usan
localhost y no dependen de operaciones funcionales aun no implementadas.

Esta spec es una propuesta para revision: requiere aprobacion de otra persona
en un PR antes de escribir los tests o implementar esta capacidad.

## ADDED Requirements

### Requirement: Introspeccion restringida
El servidor MUST deshabilitar introspeccion y Sandbox o Playground en produccion.

#### Scenario: CA-1 Produccion
- **GIVEN** NODE_ENV=production
- **WHEN** se consulta `__schema` o `__type`, incluso con alias o fragmentos,
  o se solicita una interfaz interactiva de GraphQL
- **THEN** se rechaza la introspeccion sin exponer el esquema ni detalles
  internos y no se sirve Sandbox ni Playground.

#### Scenario: CA-2 Desarrollo
- **GIVEN** NODE_ENV=development y configuracion de desarrollo habilitada
- **WHEN** se consulta `__schema` o `__type`
- **THEN** se permite la introspeccion para desarrollar sin afectar produccion.

#### Scenario: CA-3 Operacion ordinaria
- **GIVEN** el servidor iniciado en produccion o desarrollo
- **WHEN** se envia por POST una consulta valida con `__typename`
- **THEN** la consulta se procesa normalmente sin exponer detalles internos.

