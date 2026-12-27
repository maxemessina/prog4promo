# Tareas propuestas

- [ ] 1. Revisar esta propuesta, las specs 03, 04 y 35 y los limites de
  PostgreSQL; aprobar el contrato por PR antes de escribir pruebas.
- [ ] 2. Acordar responsables, inventario de escritores, respaldo y ventana
  de corte; medir incompatibilidades solo con permiso y sin publicar datos.
- [ ] 3. Por cada criterio aprobado, escribir, ejecutar y confirmar primero
  una prueba roja por comportamiento ausente; luego implementar y confirmar
  el verde en un commit separado.
- [ ] 4. Probar calculo exacto compartido y compatibilidad REST; validar
  precios, subtotales, totales y concurrencia antes de insertar pedidos.
- [ ] 5. Preparar y probar ampliacion de columna para instalaciones nuevas y
  existentes, comprobaciones previas y rollback seguro en PostgreSQL aislado.
- [ ] 6. Auditar datos activos y pedidos historicos, acordar explicitamente
  cada incompatibilidad y repetir la auditoria antes del corte.
- [ ] 7. Probar regresiones de catalogo, pedidos, panel y clientes; habilitar
  nuevas escrituras solo tras aprobacion, migracion y compatibilidad verificadas.
