# Diseño de migración GraphQL

## Contexto

La aplicación actual utiliza Express y PostgreSQL. El catálogo calcula precios mediante `calcularPrecio`. En el esquema vigente, `pedidos.mesa` es texto, no existe una tabla de mesas, el estado inicial es `abierto` y el servicio REST exige `cliente` y `mesa`. El contrato GraphQL de pedidos requiere adaptar el modelo sin perder datos históricos ni duplicar reglas de negocio.

Este documento registra las decisiones de trabajo adoptadas para TFGCO-5 con la información disponible. Son decisiones operativas de esta implementación y podrán ajustarse si el equipo aporta posteriormente datos de negocio que las contradigan.

## Goals / Non-Goals

**Goals:** implementar la API GraphQL de pedidos; preservar los datos existentes; reutilizar los servicios y cálculos del dominio; asegurar validación, autorización y atomicidad; cubrir los criterios de aceptación con pruebas.

**Non-Goals:** rediseñar el resto del dominio, modificar funcionalidades ajenas a TFGCO-5 o retirar rutas REST que no formen parte del alcance acordado.

## Decisiones generales

1. Los resolvers GraphQL validan entradas, aplican autorización y delegan la lógica de negocio en servicios. El acceso a datos permanece parametrizado y no se concatena SQL.
2. Los precios y subtotales se calculan reutilizando `calcularPrecio`; no se duplica el cálculo en resolvers.
3. La creación de un pedido y todos sus ítems se ejecuta dentro de una única transacción.
4. Los errores esperados se exponen con códigos GraphQL adecuados (`BAD_USER_INPUT`, `NOT_FOUND`, `UNAUTHENTICATED`, `FORBIDDEN`). Los errores inesperados se convierten en `INTERNAL_SERVER_ERROR` genérico, sin exponer SQL, credenciales ni stack traces.
5. Las pruebas de integración usan una base exclusiva y no deben modificar los volúmenes ni las bases de datos de otros entornos.

## Decisiones de datos para TFGCO-5

### Mesas

- Crear `mesas` con `id` como clave primaria, `numero` entero único y `activa` booleano.
- Agregar `pedidos.mesa_id` como FK nullable a `mesas(id)`.
- Mantener `pedidos.mesa` durante la migración para preservar el texto histórico.
- Para esta implementación se adopta un catálogo inicial de diez mesas numeradas del 1 al 10, todas activas. Es una decisión operativa provisional: el repositorio no contiene un catálogo oficial del negocio. Se elige un rango acotado y compatible con el escenario de aceptación (mesa 4) y con los números utilizados por los tests REST existentes.
- Los pedidos nuevos con `mesaId` deben referenciar una mesa existente y activa. Los pedidos de retiro por barra se crean sin `mesaId`.
- La aplicación GraphQL resuelve `Pedido.mesa` a partir de `mesa_id`. Un `mesa_id` nulo significa que el pedido no tiene una mesa normalizada. Para pedidos nuevos representa retiro por barra; para históricos sin correspondencia puede significar que no fue posible asociar una mesa. No se debe afirmar que todo registro histórico con `mesa_id` nulo fue un retiro.

### Pedidos históricos

- No se eliminan ni sobrescriben los valores originales de `pedidos.mesa`.
- La migración intenta asociar un valor histórico únicamente cuando, tras normalizar espacios, coincide con el número de una mesa del catálogo.
- Los valores históricos vacíos, no numéricos o fuera del catálogo conservan su texto original y quedan con `mesa_id = NULL`; no se inventa una mesa.
- La migración registra o informa cuántos pedidos quedaron sin asociación, para que puedan revisarse posteriormente.
- La columna textual se conserva durante esta etapa. No se elimina como parte de TFGCO-5.

### Estados

Se mantiene `pedidos.estado` como `TEXT` para compatibilidad con el modelo REST existente. La capa de servicio traduce entre los valores persistidos y el enum GraphQL:

| Valor persistido | Estado GraphQL |
|---|---|
| `abierto` | `PENDIENTE` |
| `preparando` | `EN_PREPARACION` |
| `listo` | `LISTO` |
| `entregado` | `ENTREGADO` |
| `cancelado` | `CANCELADO` |

- No se reescriben los estados históricos durante la migración.
- Las nuevas transiciones GraphQL persisten los valores legacy equivalentes (`preparando`, `listo`, `entregado`, `cancelado`) para mantener compatibilidad con la API y los datos existentes.
- Si se encuentra un valor persistido desconocido, no se lo convierte silenciosamente en otro estado. Se informa como error controlado y se deja el registro para revisión.
- Antes de implementar el mapeo, las pruebas deben cubrir cada valor conocido y un valor desconocido.

### Clientes históricos

El contrato GraphQL de creación no recibe `cliente`; por lo tanto, la identidad del cliente no se toma del input. La asociación o dato de cliente se deriva del contexto de sesión y de la regla de negocio que exista en el proyecto. Los pedidos históricos conservan su valor textual actual. No se introduce una FK a usuarios ni se modifica la identidad histórica como parte de este ticket sin evidencia de un requisito adicional.

### Atomicidad y permisos de base

- Pedido e ítems se insertan en una única transacción; cualquier fallo revierte todo.
- La migración de `mesas` debe otorgar a `origen_app` los permisos necesarios sobre la tabla y su secuencia, ya que los scripts iniciales de permisos no se vuelven a ejecutar automáticamente en una base ya inicializada.
- No se debe ejecutar una migración sobre datos compartidos sin respaldo y validación previa.

## Rollback

- La migración estructural se ejecuta en una transacción.
- Se conserva `pedidos.mesa`, por lo que los textos históricos originales permanecen recuperables.
- Para pedidos nuevos creados durante la etapa de compatibilidad, antes de retirar `mesa_id` se completa `pedidos.mesa` con el número de la mesa asociada cuando corresponda.
- Como los estados no se reescriben, no hace falta una conversión inversa de estados para recuperar el esquema anterior.
- No se eliminan tablas o columnas nuevas que contengan asociaciones útiles hasta haber respaldado o trasladado esa información.
- El rollback se prueba en la base aislada de migración; no se ejecuta `down -v` ni se manipulan volúmenes de otros entornos.

## Autorización

- `pedido(id)` es una consulta pública por conocimiento del identificador, según el contrato.
- La cola de pedidos y `Mesa.pedidos` requieren sesión y rol autorizado: BARISTA, MOZO o ADMIN.
- El cambio de estado solo está permitido a BARISTA y ADMIN.
- La autorización se aplica también en resolvers de campos sensibles, no solamente en la raíz de la consulta.

## Transiciones permitidas

- `PENDIENTE` → `EN_PREPARACION`
- `EN_PREPARACION` → `LISTO`
- `LISTO` → `ENTREGADO`
- `PENDIENTE` → `CANCELADO`

Cualquier otra transición se rechaza con `BAD_USER_INPUT` y no modifica el pedido.

## Riesgos y mitigaciones

- **Catálogo provisional:** el rango 1–10 no proviene de un inventario oficial; se documenta como decisión operativa revisable.
- **Históricos no asociados:** se conserva `pedidos.mesa` para no perder información aunque `Pedido.mesa` sea nulo.
- **Estados desconocidos:** se rechazan explícitamente y no se inventan equivalencias.
- **Compatibilidad REST:** se conservan los valores de estado persistidos y la columna textual de mesa.
- **Regresiones:** se ejecutan pruebas específicas y la suite existente sin tocar entornos compartidos.
