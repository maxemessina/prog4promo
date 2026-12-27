# Propuesta: completar el retiro de REST

**Estado: BORRADOR.** Requiere revision y aprobacion de otra persona en un
PR antes de escribir tests de implementacion o modificar el comportamiento.
La validacion de OpenSpec no constituye aprobacion.

## Why

TFGCO-17 requiere retirar la API REST funcional una vez migrados y probados
sus consumidores, conservando salud e imagenes. El panel todavia usa REST
para productos, indicadores, reportes, contrasena y diagnostico. Ademas,
la spec 08 exige un endpoint REST para CSRF que contradice ese estado final.
El SDL actual no ofrece reemplazos equivalentes para todas esas operaciones.

## What Changes

- Proponer operaciones GraphQL administrativas para las funciones faltantes,
  manteniendo el comportamiento util, la autorizacion y las reglas de dominio.
- Proponer el bootstrap de CSRF mediante una query GraphQL, sin retirar los
  controles de cookie, origen y token de las mutaciones ni de imagenes.
- Migrar los consumidores, comprobar equivalencia y recien entonces retirar
  los endpoints REST funcionales, excepto las dos rutas exigidas.
- Actualizar las referencias de las specs 08 y 34 cuando este cambio este
  aprobado; hasta entonces sus contratos actuales siguen vigentes.

## Capabilities

### New Capabilities

- `35-panel-restante`: productos administrativos, indicadores, reportes,
  cambio de contrasena, diagnostico y migracion de sus vistas.
- `36-bootstrap-csrf`: obtencion y renovacion del token por GraphQL.
- `37-retiro-rest`: inventario, migracion segura, pruebas y retiro final.

### Modified Capabilities

Ninguna spec consolidada se modifica en este borrador. Una vez aprobado,
deben actualizarse las referencias a `GET /api/csrf-token` en las specs 08
y 34 del cambio anterior, de manera revisada y coherente con este contrato.
La excepcion REST de la spec 01 permanece sin cambios.

## Impact

Afectaria SDL, resolvers, servicios, cliente GraphQL, panel, rutas, tests y
documentacion. Es una propuesta, no una implementacion ni evidencia TDD.
No incluye reescribir commits, cambiar datos historicos ni retirar rutas en
esta etapa. Antes del retiro se debe revisar tambien a los consumidores
externos conocidos; el repositorio por si solo no prueba que no existan.
