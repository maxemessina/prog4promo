# Decisiones de diseño — API de pedidos GraphQL

**Proyecto:** Cafetería Origen  
**Ticket:** TFGCO-5 — API de pedidos  
**Estado:** decisiones de trabajo adoptadas para implementar y verificar el ticket; revisables si aparece nueva información del negocio.

## 1. Objetivo

Implementar alta, consulta, autorización y cambio de estado de pedidos mediante GraphQL, conservando la compatibilidad con los datos y reglas existentes.

## 2. Mesas

Se crea la tabla `mesas` con:

- `id`: clave primaria.
- `numero`: entero único.
- `activa`: booleano.

Se agrega `pedidos.mesa_id`, FK nullable a `mesas(id)`. Se conserva `pedidos.mesa` (TEXT) durante esta migración.

**Catálogo inicial adoptado:** diez mesas numeradas del 1 al 10, todas activas. El repositorio no define un catálogo oficial; se adopta este rango como decisión operativa provisional, compatible con el escenario de aceptación de mesa 4 y con los números utilizados por los tests REST existentes. Una mesa nueva solo puede seleccionarse si existe y está activa.

Los pedidos de retiro por barra se crean con `mesa_id = NULL`. No se asigna una mesa ficticia.

## 3. Pedidos históricos

- Se conserva el texto original de `pedidos.mesa`.
- Se asocia `mesa_id` cuando el texto histórico, quitando espacios externos, coincide con un número del catálogo.
- Los valores vacíos, no numéricos o fuera del catálogo permanecen sin asociación (`mesa_id = NULL`), sin inventar una mesa.
- Se informa la cantidad de registros históricos no asociados.
- No se elimina `pedidos.mesa` en este ticket.

En consecuencia, `Pedido.mesa = null` indica que no existe asociación normalizada. Para pedidos nuevos significa retiro; en históricos también puede significar que el dato original no pudo asociarse. El texto original permanece disponible en la base para una revisión futura.

## 4. Estados

Se mantiene `pedidos.estado` como TEXT y se traduce en la capa de servicio:

| Persistido en PostgreSQL | GraphQL |
|---|---|
| `abierto` | `PENDIENTE` |
| `preparando` | `EN_PREPARACION` |
| `listo` | `LISTO` |
| `entregado` | `ENTREGADO` |
| `cancelado` | `CANCELADO` |

No se reescriben estados históricos. Las nuevas transiciones GraphQL persisten los valores legacy equivalentes para conservar compatibilidad REST. Un estado desconocido genera un error controlado; nunca se convierte silenciosamente.

## 5. Cliente

El input GraphQL de creación no recibe un cliente. La identidad se obtiene de la sesión/contexto y de las reglas de autorización del proyecto. Los valores históricos de `pedidos.cliente` se conservan. No se agrega una FK ni se altera la identidad histórica sin requisito explícito.

## 6. Integridad y cálculo

La creación del pedido y todos sus ítems ocurre dentro de una transacción. Si falla cualquier inserción, se revierte la operación completa.

Los precios, subtotales y total se calculan mediante la lógica existente (`calcularPrecio`); no se duplica la fórmula en los resolvers. Para el escenario de aceptación: dos expresos medianos Colombia (2 × 7360) y un muffin (2500) totalizan 17220 pesos.

## 7. Autorización y transiciones

- `pedido(id)`: consulta pública por conocimiento del ID.
- Cola de pedidos y `Mesa.pedidos`: BARISTA, MOZO y ADMIN.
- Cambio de estado: BARISTA y ADMIN.
- Transiciones permitidas: PENDIENTE → EN_PREPARACION → LISTO → ENTREGADO; también PENDIENTE → CANCELADO.
- Las transiciones no contempladas se rechazan con `BAD_USER_INPUT` sin modificar el pedido.
- Los campos sensibles aplican autorización propia, aunque se consulten desde una raíz pública.

## 8. Migración y permisos

La migración estructural se ejecuta en una transacción. Se conserva `pedidos.mesa`. Antes de retirar `mesa_id` en un eventual rollback, los pedidos nuevos con mesa asociada deben recuperar el texto `pedidos.mesa` desde `mesas.numero`. Los estados no requieren rollback de datos porque no se reescriben.

La migración debe otorgar a `origen_app` permisos de lectura/escritura sobre `mesas` y uso/lectura de su secuencia. Esto es necesario porque los scripts iniciales de permisos no se ejecutan de nuevo automáticamente en una base existente.

## 9. Pruebas

Se aplica TDD por criterio de aceptación: test rojo que falle por el comportamiento ausente, commit de evidencia roja, implementación mínima, test verde y suite relacionada. Cubrir:

- límites de 1–20 ítems y cantidades 1–20;
- mesa activa e inexistente/inactiva, productos válidos e inválidos;
- cálculo del total y escenario de mesa 4;
- atomicidad ante fallos;
- pedido individual existente e inexistente;
- autorización por rol y acceso anónimo/cliente;
- transiciones válidas e inválidas;
- mapeo de estados conocidos y desconocidos.

Las pruebas de integración usan una base exclusiva.

## 10. Criterios de revisión futura

Estas decisiones se podrán ajustar si el equipo aporta un catálogo oficial, una regla documentada distinta para pedidos históricos o una exigencia de compatibilidad diferente. Hasta entonces, se implementan de forma consistente y se deja constancia de las premisas adoptadas.
