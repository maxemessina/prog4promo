# Tareas propuestas

Todas las tareas de implementacion estan pendientes y requieren spec aprobada.
Por cada CA se escribe, ejecuta y commitea primero su test rojo; luego se
implementa y commitea el verde. No crear commits automaticamente.

## 1. Contrato e infraestructura

- [ ] 1.1 Definir la migracion de mesas y estados con el grupo; verificar con
  ejemplos de datos historicos y rollback antes de aprobar `04-crear-pedido`.
- [ ] 1.2 Implementar `01-endpoint`: tests de transporte, errores seguros,
  excepciones REST, codegen y esquema distinto en test/produccion.
- [ ] 1.3 Cubrir cada CA de `25-introspeccion`, `26-alias`, `27-profundidad`,
  `28-complejidad`, `29-batching-http`, `31-sugerencias` y `32-tamano` con
  tests de seguridad aislados y comprobar limites y errores publicos.

## 2. Funcionalidades

- [ ] 2.1 `02-catalogo` y `03-precio`: tests por filtro, SQL parametrizado,
  producto faltante y precio de dominio antes de implementar cada CA.
- [ ] 2.2 `04-crear-pedido` y `05-seguir-pedido`: tests de limites, mesa y
  producto invalidos, total, transaccion y seguimiento publico por ID.
- [ ] 2.3 `06-cola-barra`: tests por rol, filtro y cada transicion permitida
  y rechazada, incluida cancelacion.
- [ ] 2.4 `07-resenas` y `08-sesion`: tests de rangos, escape, sesion por
  cookie, logout, login uniforme y manejo de errores.
- [ ] 2.5 `09-administracion`: tests por rol y campo, autorrol, fechas,
  agregados y allowlist de host sin shell.
- [ ] 2.6 `10-batching-datos` y `30-autorizacion-campos`: tests de N+1 con 1
  y 20 pedidos y permisos de campos anidados para los cuatro contextos.

## 3. Cliente y regresion

- [ ] 3.1 Migrar operaciones del sitio y panel, conservando comportamiento;
  comprobar cliente unico, variables, Zod, errores y seguridad con tests.
- [ ] 3.2 Crear cola de barra; probar una consulta con items/mesas, acciones
  permitidas y actualizacion cada 10 segundos.
- [ ] 3.3 Migrar los tests TP4 y justificar en PR cualquier eliminacion;
  ejecutar unitarios, resolvers, integracion, seguridad y checklist.
- [ ] 3.4 Agregar dos E2E con API real y reset/seed antes de cada caso:
  compra de cliente y recorrido de barista hasta LISTO.
- [ ] 3.5 Documentar schema final, operaciones, ejecucion, comparacion REST
  contra GraphQL, reflexiones de seguridad y evidencias de IA exigidas.

## Workflow follow-up

- Archivar el cambio en OpenSpec solo despues de implementar y revisar todas
  las capacidades; no confundir validacion de formato con aprobacion humana.
