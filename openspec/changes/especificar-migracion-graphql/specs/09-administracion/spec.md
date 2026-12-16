# 09 - Administracion

## Purpose

Restringir usuarios, roles, reportes y diagnostico de conexion a administracion.

### SDL y diseno

```graphql
type ReporteOrigen { origen: String!, unidades: Int!, facturado: Int! }
type Query { usuarios: [Usuario!]!, reportePorOrigen(desde: String, hasta: String): [ReporteOrigen!]! }
type Mutation { cambiarRol(usuarioId: ID!, rol: Rol!): Usuario!, probarConexion(host: String!): Boolean! }
```

Zod valida fechas, IDs y host; helpers de autorizacion protegen cada resolver;
servicios parametrizan SQL y ejecutan sin shell. Acordar fronteras de fecha y
lista de hosts en PR antes de aprobar. Tests por CA, rol y error.

## ADDED Requirements

### Requirement: Operaciones administrativas
Las operaciones administrativas MUST requerir rol ADMIN en cada resolver sensible.

#### Scenario: CA-1 Control de roles
- **GIVEN** un anonimo, cliente, barista y admin
- **WHEN** ejecutan usuarios, cambiarRol, reportePorOrigen o probarConexion
- **THEN** solo admin accede; sin sesion recibe UNAUTHENTICATED y otros roles FORBIDDEN.

#### Scenario: CA-2 Cambio del propio rol
- **GIVEN** un admin autenticado
- **WHEN** intenta cambiar su propio rol
- **THEN** recibe FORBIDDEN y no se modifica el usuario.

#### Scenario: CA-3 Reporte por origen
- **GIVEN** ventas de distintos origenes y fechas
- **WHEN** un admin consulta el reporte con limites de fechas validos
- **THEN** recibe unidades y facturado por origen dentro del intervalo.

#### Scenario: CA-4 Entrada invalida o usuario ausente
- **GIVEN** rol o fecha invalida, o un usuario inexistente
- **WHEN** un admin ejecuta la operacion
- **THEN** responde BAD_USER_INPUT o NOT_FOUND respectivamente, sin filtrar detalles.

#### Scenario: CA-5 Conexion segura
- **GIVEN** un host dentro o fuera de la lista permitida
- **WHEN** un admin prueba la conexion
- **THEN** solo procesa el host permitido, sin shell; rechaza el resto con BAD_USER_INPUT.

