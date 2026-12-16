# Propuesta: migrar Cafeteria Origen a GraphQL

## Why

El cliente REST necesita varias peticiones y recibe datos innecesarios. El TP
final requiere una API GraphQL tipada sin perder las mitigaciones del TP4.

## What Changes

- **BREAKING**: migrar la API funcional y sus consumidores a `POST /graphql`;
  conservar el healthcheck y la subida de imagenes REST con sus controles.
- Mantener dominio y seguridad, agregar limites especificos de GraphQL, y
  migrar tests existentes en lugar de eliminarlos sin justificacion.
- Especificar las diez funcionalidades y las ocho fallas en capacidades
  separadas para revisarlas antes de implementarlas.

## Capabilities

### New Capabilities

- `01-endpoint`: transporte GraphQL y errores.
- `02-catalogo`: filtros y consulta por identificador.
- `03-precio`: precio calculado por el dominio.
- `04-crear-pedido`: alta validada y total del pedido.
- `05-seguir-pedido`: consulta publica de un pedido.
- `06-cola-barra`: cola y transiciones autorizadas.
- `07-resenas`: lectura y creacion segura de resenas.
- `08-sesion`: inicio, cierre y consulta de sesion.
- `09-administracion`: usuarios, roles, reporte y conexion.
- `10-batching-datos`: carga eficiente de relaciones sin N+1.
- `25-introspeccion`: introspeccion y herramientas en produccion.
- `26-alias`: limite de alias y de intentos de login.
- `27-profundidad`: limite de profundidad por operacion.
- `28-complejidad`: presupuesto de costo y limites de listas.
- `29-batching-http`: tratamiento seguro de lotes HTTP.
- `30-autorizacion-campos`: proteccion de relaciones sensibles.
- `31-sugerencias`: ocultar sugerencias en produccion.
- `32-tamano`: limite del cuerpo de solicitud.

### Modified Capabilities

Ninguna: no hay specs OpenSpec anteriores en este repositorio.

## Impact

El trabajo futuro afectara SDL, Express, servicios, sesiones, cliente web,
pruebas, documentacion y dependencias. El equipo aprobo el contrato de
referencia del scaffold; las demas specs y decisiones pendientes requieren
revision y aprobacion antes de implementarse.
