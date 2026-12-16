# 08 - Sesion

## Purpose

Conservar la sesion por cookie del TP4 para login, identidad y cierre de sesion.

### SDL y diseno

```graphql
type Usuario { id: ID!, usuario: String!, rol: Rol! }
type Query { yo: Usuario }
type Mutation { login(usuario: String!, contrasena: String!): Usuario!, logout: Boolean! }
```

Contexto obtiene sesion por request; resolver valida Zod, usa servicio de
usuarios y cuenta cada intento segun spec 26. Tests con `executeOperation` e
integracion HTTP/cookie para cada CA; errores internos son genericos.

## ADDED Requirements

### Requirement: Sesion autenticada
La API MUST reutilizar la sesion y conservar los controles de autenticacion existentes.

#### Scenario: CA-1 Login y yo
- **GIVEN** credenciales validas
- **WHEN** se ejecuta login y luego yo con la cookie recibida
- **THEN** ambos devuelven el usuario autenticado sin exponer su contrasena.

#### Scenario: CA-2 Credenciales invalidas
- **GIVEN** un usuario inexistente y una contrasena incorrecta para usuario existente
- **WHEN** se intenta login en cada caso
- **THEN** ambos fallan con el mismo mensaje publico y codigo UNAUTHENTICATED.

#### Scenario: CA-3 Logout
- **GIVEN** una sesion activa
- **WHEN** se ejecuta logout y se consulta yo con la cookie anterior
- **THEN** la sesion queda invalidada y yo devuelve null.

#### Scenario: CA-4 Protecciones de cookie
- **GIVEN** una sesion creada
- **WHEN** se examinan la cookie y las solicitudes mutantes
- **THEN** se conservan HttpOnly, SameSite, Secure en produccion y controles CSRF del TP4.

