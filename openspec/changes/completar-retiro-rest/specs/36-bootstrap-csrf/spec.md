# 36 - Bootstrap CSRF

## Purpose

Proponer la obtencion del token CSRF mediante GraphQL para compatibilizar la
proteccion vigente con las dos excepciones REST finales. Borrador pendiente
de aprobacion: la spec 08 y `GET /api/csrf-token` siguen vigentes hasta que
se apruebe, implemente y despliegue el reemplazo.

### SDL propuesto

```graphql
extend type Query {
  tokenCsrf: String!
}
```

La query se envia por POST `/graphql`; no necesita token previo. Usa la
sesion o la cookie anonima de la solicitud y puede establecer la cookie
anonima HttpOnly. La respuesta se sirve con `Cache-Control: no-store`. Las
mutaciones seleccionadas siguen requiriendo origen permitido, cookie y token
valido en `X-CSRF-Token`; imagenes conserva sus mismos controles.

## ADDED Requirements

### Requirement: Emision y renovacion del token

La API MUST emitir un token ligado al contexto real de la solicitud, sin
aceptar del cliente una identidad alternativa ni exponerlo en logs o errores.

#### Scenario: CA-12 Bootstrap anonimo
- **GIVEN** un navegador sin sesion ni cookie anonima
- **WHEN** consulta `tokenCsrf` por POST `/graphql`
- **THEN** recibe un token y una cookie anonima HttpOnly asociados, la respuesta indica `no-store` y puede usarlos para una mutacion permitida.

#### Scenario: CA-13 Cambios de sesion
- **GIVEN** un token anonimo o autenticado y su cookie correspondiente
- **WHEN** se realiza login o logout y se obtiene un nuevo token
- **THEN** el cliente descarta el token previo y las siguientes mutaciones usan el token del nuevo contexto; el token anterior no autoriza el nuevo contexto.

#### Scenario: CA-14 Emision fallida y concurrencia
- **GIVEN** una falla al obtener el token o solicitudes concurrentes alrededor de un cambio de sesion
- **WHEN** el cliente intenta una mutacion o subida protegida
- **THEN** no envia una operacion sin token valido, no reutiliza un token de otro contexto y muestra un error seguro si no puede obtener uno.

### Requirement: Conservacion de protecciones

El bootstrap MUST NOT sustituir ni debilitar las comprobaciones de CSRF,
origen, limites GraphQL, cookies o protecciones de Apollo existentes.

#### Scenario: CA-15 Mutacion o imagen invalida
- **GIVEN** una mutacion GraphQL o subida de imagen con token ausente, invalido o de otro contexto, o un origen no permitido
- **WHEN** se envia la solicitud
- **THEN** se rechaza antes de modificar datos o guardar el archivo.

#### Scenario: CA-16 Mutacion e imagen validas
- **GIVEN** el contexto, cookie, origen y token validos y ADMIN para imagenes
- **WHEN** se ejecuta una mutacion permitida o se sube una imagen valida
- **THEN** la proteccion no impide la operacion y se mantienen las validaciones del endpoint de imagenes.
