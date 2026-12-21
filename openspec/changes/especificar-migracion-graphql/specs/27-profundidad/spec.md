# 27 - Profundidad

## Purpose

Limitar el anidamiento de las consultas y proteger el servidor y la base de datos.

### SDL y diseno

Sin cambios al SDL. Regla de validacion en `seguridad.ts` cuenta niveles de
campos tras expandir fragmentos; probar frontera, fragmentos y ausencia de
ejecucion para CA-1 y CA-2 mediante solicitudes locales.

## ADDED Requirements

### Requirement: Profundidad maxima
El servidor MUST rechazar operaciones con profundidad superior a 6.

#### Scenario: CA-1 Limite exacto
- **GIVEN** dos operaciones validas de profundidad 6 y 7
- **WHEN** se envian por separado
- **THEN** se admite la de profundidad 6 y se rechaza la de 7 con BAD_USER_INPUT antes de invocar resolvers.

#### Scenario: CA-2 Fragmentos
- **GIVEN** una operacion con relaciones anidadas distribuidas entre fragmentos
- **WHEN** su profundidad efectiva excede 6
- **THEN** se rechaza igualmente sin ejecutar consultas SQL.

