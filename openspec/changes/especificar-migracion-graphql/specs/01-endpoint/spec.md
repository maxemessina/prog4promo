# 01 - Endpoint y errores

## Purpose

Publicar la API funcional mediante un contrato GraphQL unico y errores seguros.

### SDL y diseno

El SDL general esta en las specs de cada capacidad; `resetear` y `sembrar`
solo se agregan al schema de test. Apollo sobre Express usa `schema.graphql`,
contexto de sesion, resolvers generados y `formatError` en `seguridad.ts`.
Los servicios conservan consultas parametrizadas. Ver `design.md`, decisiones
1 y 2. Cada CA tiene test HTTP o unitario antes de implementarse.

## ADDED Requirements

### Requirement: Transporte GraphQL
La API MUST aceptar operaciones por POST /graphql y no aceptar mutaciones GET.

#### Scenario: CA-1 Operacion nombrada por POST
- **GIVEN** una query GraphQL valida y nombrada
- **WHEN** se envia por POST /graphql con JSON y variables
- **THEN** responde con el resultado GraphQL bajo `data`.

#### Scenario: CA-2 Mutacion por GET
- **GIVEN** una mutacion valida
- **WHEN** se intenta ejecutar por GET
- **THEN** se rechaza sin modificar datos.

#### Scenario: CA-3 Excepciones REST
- **GIVEN** la migracion concluida
- **WHEN** se consulta la aplicacion
- **THEN** permanecen GET /api/salud y POST /api/admin/imagenes con sus controles, sin rutas REST funcionales adicionales.

### Requirement: Errores publicos seguros
El servidor MUST expresar errores esperados mediante `errors[].extensions.code`.

#### Scenario: CA-4 Error esperado
- **GIVEN** una entrada invalida, recurso faltante, falta de sesion, rol insuficiente o limite excedido
- **WHEN** se ejecuta la operacion
- **THEN** devuelve respectivamente BAD_USER_INPUT, NOT_FOUND, UNAUTHENTICATED, FORBIDDEN o TOO_MANY_REQUESTS con mensaje legible en castellano.

#### Scenario: CA-5 Error inesperado
- **GIVEN** una excepcion interna
- **WHEN** llega a la respuesta GraphQL
- **THEN** el codigo es INTERNAL_SERVER_ERROR y el mensaje generico no expone SQL, secretos ni stack.

#### Scenario: CA-6 Contrato de test aislado
- **GIVEN** una instancia con NODE_ENV=test o production
- **WHEN** se inspecciona el esquema
- **THEN** `resetear` y `sembrar` solo existen en test y permiten aislar los E2E.

