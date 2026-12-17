# 29 - Batching HTTP

## Purpose

Impedir que una solicitud HTTP eluda controles enviando muchas operaciones juntas.

### SDL y diseno

Sin cambios al SDL. Configurar Apollo con batching deshabilitado y comprobarlo
por HTTP en localhost. El rechazo usa respuesta HTTP 400 segura; si se
representa como error GraphQL, usar BAD_USER_INPUT. Tests para CA-1 y CA-2.

## ADDED Requirements

### Requirement: Deshabilitar lotes HTTP
El servidor MUST rechazar cuerpos JSON que sean arreglos de operaciones.

#### Scenario: CA-1 Lote rechazado
- **GIVEN** un arreglo JSON con dos operaciones validas
- **WHEN** se envia por POST /graphql
- **THEN** se rechaza el lote completo sin ejecutar resolvers ni producir escrituras.

#### Scenario: CA-2 Operacion unica
- **GIVEN** un objeto JSON con una sola operacion valida
- **WHEN** se envia por POST /graphql
- **THEN** la operacion se procesa normalmente si cumple sus demas controles,
  incluido el token CSRF valido cuando se trata de una mutacion.

