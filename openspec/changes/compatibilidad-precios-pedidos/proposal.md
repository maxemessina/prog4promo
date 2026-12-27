# Propuesta: compatibilidad de precios y pedidos

**Estado: BORRADOR.** Requiere revision y aprobacion de otra persona en un
PR antes de escribir pruebas de implementacion o cambiar el comportamiento.
Este documento no demuestra aprobacion ni autoriza ejecutar migraciones.

## Why

La enmienda de la spec 35 permite un precio final entero de hasta
2147483647, pero un subtotal o el total de un pedido pueden superar el
rango de GraphQL `Int`. Ademas, `pedido_items.precio_unitario` es
`NUMERIC(10,2)`: solo admite hasta 99999999.99, menos que ese precio.

Los productos y pedidos existentes tambien pueden contener valores que no
sean representables por los campos `Int!`. No se conocen los datos reales
ni se puede decidir su correccion automaticamente.

## What Changes

- Proponer calculo decimal exacto compartido, validacion de precios, subtotales
  y total antes de insertar, y ampliacion de la columna de precio unitario.
- Proponer un diagnostico de compatibilidad de datos existentes y un bloqueo
  del despliegue mientras haya incompatibilidades sin resolver.
- Actualizar las referencias de las specs 03 y 04 en este PR y preservar los
  contratos vigentes de seguridad, atomicidad y datos historicos.

## Capabilities

### New Capabilities

- `38-compatibilidad-historica`: comprobacion sin escrituras, decisiones
  explicitas y verificacion antes del despliegue.

### Modified Capabilities

- `03-precio`: precision decimal en la regla unica de dominio.
- `04-crear-pedido`: rangos verificables antes de persistir y compatibilidad
  de la columna con los precios admitidos.

## Impact

La propuesta afectaria el dominio de precios, servicios GraphQL y REST,
creacion y lectura de pedidos, migraciones PostgreSQL, pruebas y despliegue.
No modifica datos, no elimina rutas y no implica que TFGCO-17 este terminado.
El equipo puede rechazarla y acordar otro contrato antes de implementarla.
