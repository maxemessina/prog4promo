# 08 - Sesion

## Purpose

Conservar la sesion por cookie del TP4 para login, identidad y cierre de sesion.

### SDL y diseno

```graphql
type Usuario { id: ID!, usuario: String!, rol: Rol! }
type Query { yo: Usuario, tokenCsrf: String! }
type Mutation { login(usuario: String!, contrasena: String!): Usuario!, logout: Boolean! }
```

Contexto obtiene sesion por request; resolver valida Zod, usa servicio de
usuarios y cuenta cada intento segun spec 26. Tests con `executeOperation` e
integracion HTTP/cookie para cada CA; errores internos son genericos.

Para POST /graphql, la operacion seleccionada determina si debe verificarse
CSRF: una mutacion conserva el control de origen y token del TP4, incluso
para sesiones anonimas; una query no exige token. El cliente obtiene el token
mediante `tokenCsrf` por POST /graphql y lo envia en X-CSRF-Token junto con
su cookie. La emision, renovacion, concurrencia y proteccion de la respuesta
siguen los CA-12 a CA-16 de la spec 36 `bootstrap-csrf`.

Durante la transicion, GET /api/csrf-token permanece disponible para los
consumidores que aun no migraron. No se retira hasta migrarlos y verificar
sus reemplazos, conforme a la spec 37. La proteccion de Apollo para tipos de
contenido y preflight se conserva: no sustituye la comprobacion del token y
origen del TP4.

## ADDED Requirements

### Requirement: Sesion autenticada
La API MUST reutilizar la sesion y conservar los controles de autenticacion existentes.

El cliente MUST obtener el token mediante `tokenCsrf` conforme a la spec 36.
Durante la transicion, GET /api/csrf-token MUST permanecer disponible para
consumidores pendientes hasta cumplir las condiciones de retiro de la spec 37.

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

#### Scenario: CA-5 CSRF en mutaciones HTTP
- **GIVEN** una mutacion seleccionada, con sesion autenticada o anonima
- **WHEN** se envia por POST /graphql sin token valido para su sesion o desde un origen no permitido
- **THEN** se rechaza con HTTP 403 antes de ejecutar resolvers o producir cambios.

#### Scenario: CA-6 Solicitudes validas
- **GIVEN** una mutacion seleccionada con cookie y token validos y origen permitido, o una query seleccionada sin token
- **WHEN** se envia por POST /graphql
- **THEN** la proteccion CSRF no impide su ejecucion; la seleccion usa operationName cuando hay varias operaciones.

