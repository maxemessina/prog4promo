# Diseno propuesto

## Context

La base actual tiene Express y PostgreSQL; el catalogo calcula precios con
`calcularPrecio`. `pedidos.mesa` es texto, no existe tabla de mesas, el estado
inicial actual es `abierto` y el servicio exige `cliente` y `mesa`. Esos
detalles NO cumplen directamente el nuevo contrato. El contrato de referencia
del scaffold fue aprobado por el equipo; las demas specs y decisiones pendientes
requieren su propia revision antes de implementarse.

## Goals / Non-Goals

**Goals:** mantener el dominio, el acceso parametrizado y la seguridad del TP4;
definir contrato, casos verificables y pruebas para la migracion.

**Non-Goals:** reescribir todo el dominio, implementar la API en este ticket,
habilitar consultas ofensivas externas o afirmar que ya se revisaron las specs.

## Decisions

1. Apollo Server 4 sobre Express con `POST /graphql`, SDL como fuente de verdad,
   codegen de resolvers, sesion por cookie existente y DataLoader por request.
   Los resolvers validan con Zod, comprueban permisos y llaman servicios; la
   logica y el acceso a datos se mantienen en servicios. No se usa SQL
   concatenado. Se migran REST y tests gradualmente; se conservan salud y
   subida de archivos. Comparar y aprobar los cambios de contrato en PR.
2. Los errores esperados usan `BAD_USER_INPUT`, `NOT_FOUND`,
   `UNAUTHENTICATED`, `FORBIDDEN` o `TOO_MANY_REQUESTS`; inesperados usan
   `INTERNAL_SERVER_ERROR` generico, sin stack ni SQL. Las validaciones
   GraphQL previas a resolvers tambien deben mapearse consistentemente.
3. La migracion de pedidos requiere una decision de datos **pendiente de
   aprobacion**, no asumir que `mesaId` ya existe: definir con el grupo un
   catalogo de mesas valido y como mapear historicos, usuarios sin nombre y
   estados existentes. La spec de pedido exige que una mesa inexistente falle,
   por lo que no se puede aprobar ni implementar esa parte sin resolverlo.
   Mantener historicos y probar rollback de la migracion.
4. `Pedido.mesa` y `Mesa.pedidos` usan resolvers y loaders por solicitud;
   `Mesa.pedidos` exige rol incluso desde una raiz publica. Cargas agrupadas
   por clave deben preservar orden y resultados faltantes, sin cache entre
   usuarios. El test compara conteos SQL con 1 y 20 pedidos.

### Propuesta de migración de pedidos (TFGCO-5)

#### Mesas
- Crear una tabla `mesas` con `id` como clave primaria, `numero` como entero único y `activa` como booleano.
- Agregar `mesa_id` a `pedidos` como FK nullable hacia `mesas(id)`.
- Conservar la columna `pedidos.mesa` durante la migración para preservar los datos históricos.
- Los pedidos nuevos sin mesa se registrarán con `mesa_id = NULL`, correspondientes al retiro por barra.
- No definir todavía el catálogo inicial de mesas: requiere acuerdo del equipo.
- Definir cómo representar los pedidos históricos cuya mesa no pueda asociarse con una entrada del nuevo catálogo.

#### Estados
Propuesta de equivalencias:

| Estado anterior | Estado GraphQL |
|---|---|
| abierto | PENDIENTE |
| preparando | EN_PREPARACION |
| listo | LISTO |
| entregado | ENTREGADO |
| cancelado | CANCELADO |

- Mantener `pedidos.estado` como TEXT en PostgreSQL.
- Antes de migrar, verificar todos los valores históricos existentes.
- Si aparecen estados desconocidos, detener la migración y solicitar revisión.
- No eliminar ni sobrescribir información histórica sin una estrategia de recuperación.

#### Rollback
- La migración debe ejecutarse dentro de una transacción.
- Conservar `pedidos.mesa` y los valores originales de estado hasta validar la migración.
- Documentar cómo revertir los estados y eliminar `mesa_id` y `mesas` sin perder información.
- Probar el rollback sobre una base de datos aislada antes de aplicarlo a datos compartidos.
- Respaldar los valores originales de estado antes de convertirlos, para permitir una recuperación exacta sin sobrescribir cambios posteriores.
#### Estado de aprobación
- Propuesta inicial de mesas: aceptada informalmente por Tomás.
- Equivalencias de estados: aceptadas informalmente por Tomás.
- Aprobación formal mediante PR: pendiente.
- Catálogo inicial de mesas y estrategia definitiva de rollback: pendientes.

5. Seguridad GraphQL: introspeccion y sugerencias desactivadas en produccion;
   maximo 6 niveles; presupuesto propuesto de 5000; limites de listas;
   batching HTTP deshabilitado; body maximo 100 KiB; maximo propuesto de 10
   alias y contador de login por intento, no por solicitud. Estos umbrales
   propuestos se revisan antes de aprobar la spec; los limites de login
   conservan los del TP4.
6. El cliente centraliza red en `graphql.js`, usa operaciones nombradas y
   variables, valida respuestas con Zod, maneja `errors` aun con HTTP 200 y
   usa `textContent`. La cola consulta y se actualiza cada 10 segundos.

## Risks / Trade-offs

- [Mesas, estados y datos existentes no coinciden con el SDL] → bloquear
  aprobacion de esa parte hasta definir catalogo, conversion y rollback.
- [Consultas publicas acceden a relaciones privadas] → autorizacion en cada
  campo sensible y pruebas con contextos anonimo, cliente, barista y admin.
- [Regresiones REST o seguridad] → migrar tests, conservar excepciones REST y
  comparar la bateria completa antes de retirar rutas.

## Migration Plan

Desarrollar en ramas por funcionalidad a partir de specs aprobadas; mantener
el servicio REST mientras se implementan equivalentes GraphQL y se migran
clientes y pruebas. Antes de retirar rutas, verificar regresiones y excepciones
del enunciado. El rollback conserva el codigo anterior y revierte cambios de
datos mediante una migracion probada; no borrar datos existentes.
