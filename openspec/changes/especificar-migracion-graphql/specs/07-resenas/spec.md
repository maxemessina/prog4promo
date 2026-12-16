# 07 - Resenas

## Purpose

Permitir resenas autenticadas sin perder validaciones ni protecciones contra XSS.

### SDL y diseno

```graphql
type Resena { id: ID!, autor: String!, texto: String!, puntaje: Int!, creadaEn: String! }
type Query { resenas: [Resena!]! }
type Mutation { crearResena(texto: String!, puntaje: Int!): Resena! }
```

Resolver autentica y valida Zod; servicio parametriza SQL; cliente usa
`textContent`. Tests de cada CA en resolvers y cliente; errores inesperados
usan INTERNAL_SERVER_ERROR generico.

## ADDED Requirements

### Requirement: Crear y mostrar resenas
El sistema MUST requerir sesion, validar contenido y mostrar texto sin interpretarlo como HTML.

#### Scenario: CA-1 Resena valida
- **GIVEN** una persona autenticada, texto de 1 a 500 caracteres y puntaje entero de 1 a 5
- **WHEN** crea la resena
- **THEN** se guarda el texto tal cual y la resena aparece en la consulta.

#### Scenario: CA-2 Datos invalidos
- **GIVEN** texto vacio o mayor de 500, o puntaje fuera de 1 a 5 o no entero
- **WHEN** intenta crear la resena
- **THEN** devuelve BAD_USER_INPUT y no guarda datos.

#### Scenario: CA-3 Sin sesion
- **GIVEN** una persona anonima
- **WHEN** intenta crear una resena
- **THEN** devuelve UNAUTHENTICATED.

#### Scenario: CA-4 Texto con marcado
- **GIVEN** una resena guardada que contiene marcado HTML
- **WHEN** se muestra en el cliente
- **THEN** se presenta como texto sin ejecutarse ni insertarse como HTML.

