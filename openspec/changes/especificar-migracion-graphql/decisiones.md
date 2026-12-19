# Decisiones de diseño — Migración de pedidos a GraphQL

**Proyecto:** Cafetería Origen  
**Ticket:** TFGCO-5 — API de pedidos  
**Estado:** Propuesta pendiente de aprobación formal.

## 1. Objetivo

Documentar las decisiones de diseño necesarias para migrar la gestión de pedidos desde la API REST existente hacia GraphQL, conservando la compatibilidad con los datos históricos y evitando pérdidas de información.

## 2. Estructura de mesas

### Propuesta

Crear una nueva tabla `mesas` con la siguiente estructura:

- `id`: clave primaria.
- `numero`: número de mesa, entero y único.
- `activa`: booleano para indicar si la mesa está habilitada.

Agregar la columna `mesa_id` a la tabla `pedidos`:

- Tipo entero.
- Clave foránea hacia `mesas(id)`.
- Nullable, para permitir pedidos de retiro por barra.

### Compatibilidad histórica

- Conservar la columna actual `pedidos.mesa` durante la migración.
- No eliminar ni sobrescribir los valores históricos.
- No definir un catálogo inicial de mesas hasta obtener acuerdo del equipo.
- Definir cómo tratar los pedidos históricos cuya mesa no pueda asociarse con una mesa del nuevo catálogo.

**Estado:** propuesta aceptada informalmente por Tomás. Pendiente de aprobación formal mediante PR.

## 3. Estados de los pedidos

Se propone conservar `pedidos.estado` como `TEXT` en PostgreSQL y utilizar el siguiente mapeo:

| Estado anterior | Estado GraphQL |
|---|---|
| abierto | PENDIENTE |
| preparando | EN_PREPARACION |
| listo | LISTO |
| entregado | ENTREGADO |
| cancelado | CANCELADO |

Antes de realizar la conversión:

- Verificar todos los valores existentes en la base.
- Detener la migración si aparecen estados desconocidos.
- Conservar los valores originales para permitir una recuperación exacta.
- No sobrescribir información histórica sin una estrategia de recuperación.

**Estado:** equivalencias aceptadas informalmente por Tomás. Pendiente de aprobación formal mediante PR.

## 4. Pedidos sin mesa

Los pedidos de retiro por barra se representarán con:

- `mesa_id = NULL`.
- `Pedido.mesa = null` en GraphQL.

No se asignará una mesa ficticia a estos pedidos.

## 5. Integridad de los pedidos

La creación de un pedido y sus ítems deberá realizarse dentro de una transacción.

Esto garantiza que:

- Si todas las inserciones se completan, se confirma la operación.
- Si falla alguna inserción, se revierte toda la operación.
- No quedan pedidos incompletos ni ítems huérfanos.

Los precios y el total deberán calcularse utilizando la lógica de negocio existente, evitando duplicar el cálculo en los resolvers GraphQL.

## 6. Autorización

Se respetarán los permisos establecidos en la especificación de GraphQL:

- La consulta individual `pedido(id)` será pública.
- La consulta de la cola de pedidos estará restringida a los roles autorizados.
- `Mesa.pedidos` requerirá autorización incluso cuando se consulte desde una operación pública.
- El cambio de estado estará permitido únicamente para BARISTA y ADMIN.

Los errores de autenticación y autorización deberán distinguirse correctamente.

## 7. Transiciones de estado

Se propone respetar las siguientes transiciones:

- PENDIENTE → EN_PREPARACION.
- EN_PREPARACION → LISTO.
- LISTO → ENTREGADO.
- PENDIENTE → CANCELADO.

Las transiciones no contempladas deberán rechazarse con `BAD_USER_INPUT`, sin modificar el pedido.

## 8. Migración y rollback

La migración deberá:

1. Ejecutarse dentro de una transacción.
2. Verificar los estados históricos antes de convertirlos.
3. Conservar la columna `mesa` original.
4. Preservar los valores originales de estado.
5. Documentar los pasos de reversión.
6. Probarse sobre una base aislada antes de aplicarse a datos compartidos.

El rollback deberá permitir recuperar la estructura y los valores originales sin perder información.

## 9. Estrategia de pruebas

Se utilizará TDD (red → verde):

- Validar los límites de cantidad de ítems y unidades.
- Comprobar la existencia de mesas y productos.
- Verificar el cálculo del total.
- Comprobar la atomicidad de la creación.
- Verificar permisos por rol.
- Probar todas las transiciones válidas e inválidas.
- Comprobar los errores GraphQL esperados.

Los tests deberán ejecutarse sobre una base de datos exclusiva, sin afectar otros entornos.

## 10. Decisiones pendientes

- [ ] Aprobar formalmente la estructura de `mesas`.
- [ ] Definir el catálogo inicial de mesas.
- [ ] Acordar el tratamiento de pedidos históricos sin correspondencia de mesa.
- [ ] Aprobar formalmente las equivalencias de estados.
- [ ] Definir y revisar el procedimiento definitivo de rollback.
- [ ] Aprobar la especificación mediante PR antes de comenzar la implementación dependiente.

## 11. Estado de aprobación

| Decisión | Estado |
|---|---|
| Creación de tabla `mesas` | Aceptación informal de Tomás |
| Columna `pedidos.mesa_id` nullable | Propuesta |
| Equivalencias de estados | Aceptación informal de Tomás |
| Catálogo inicial de mesas | Pendiente |
| Tratamiento de datos históricos | Pendiente |
| Rollback definitivo | Pendiente |
| Aprobación formal del equipo | Pendiente |

---

