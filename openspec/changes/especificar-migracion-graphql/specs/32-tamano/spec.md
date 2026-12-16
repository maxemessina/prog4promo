# 32 - Tamano de solicitud

## Purpose

Limitar el tamano recibido antes de analizar documentos o variables GraphQL.

### SDL y diseno

Sin cambios al SDL. Aplicar parser limitado a `POST /graphql` antes de Apollo;
no romper el limite propio de subida REST. Probar bytes exactos y ausencia de
ejecucion para cada CA mediante Supertest en localhost.

## ADDED Requirements

### Requirement: Body acotado
POST /graphql MUST rechazar cuerpos superiores a 100 KiB antes de resolver.

#### Scenario: CA-1 Limite
- **GIVEN** cuerpos JSON validos de 102400 y 102401 bytes
- **WHEN** se envian al endpoint
- **THEN** el primero supera la validacion de tamano y el segundo se rechaza con HTTP 413 sin ejecutar resolvers.

#### Scenario: CA-2 Respuesta segura
- **GIVEN** un cuerpo mayor al limite
- **WHEN** se recibe el rechazo
- **THEN** la respuesta no incluye contenido del documento, stack ni datos internos.

