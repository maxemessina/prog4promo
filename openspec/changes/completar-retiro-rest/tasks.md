# Tareas propuestas

**Bloqueo previo:** otra persona debe revisar y aprobar en PR la propuesta,
diseno, SDL, criterios, limites de entrada y resolucion de CSRF. La validacion
automatica no aprueba el contrato. No implementar antes de esa aprobacion.

- [ ] 1. Revisar el inventario con el equipo y confirmar consumidores
  externos, decisiones sobre variedades, pedidos, comentarios y edicion de
  usuarios, cobertura de login/rate limiting y plan de despliegue.
- [ ] 2. Acordar longitudes de entradas y representacion decimal; aprobar el
  contrato y actualizar, con revision, las referencias CSRF en las specs 08 y 34.
- [ ] 2a. Revisar la enmienda de limites y precios de la spec 35, incluida la
  compatibilidad de datos existentes y el rango de subtotales y totales.
  Aprobar en PR la decision y actualizar la spec de pedidos antes de cambiar
  su implementacion; la enmienda no constituye aprobacion automatica.
- [ ] 3. Para cada CA-1 a CA-16, escribir y ejecutar primero un test nombrado
  que falle por el comportamiento ausente; guardar evidencia y hacer commit
  rojo manual. Implementar el minimo, ejecutar el test y hacer commit verde
  manual separado. Ejecutar regresiones relacionadas despues de cada bloque.
- [ ] 4. Implementar productos administrativos, edicion y baja logica;
  probar validaciones, permisos, paginacion y preservacion historica.
- [ ] 5. Implementar resumen y detalle por variedad, contrasena propia y
  diagnostico; contrastar calculos con servicios y datos PostgreSQL aislados.
- [ ] 6. Implementar bootstrap GraphQL CSRF y migrar el cliente compartido
  y la subida; probar sesion anonima, login, logout, concurrencia y origen.
- [ ] 7. Migrar el panel con variables, respuestas y errores validados;
  probar interfaz, limites de paginacion y formularios fallidos.
- [ ] 8. Para CA-17 a CA-20 seguir el mismo ciclo rojo/verde, una vez acordado
  el plan; verificar y migrar clientes, bundle, fixtures E2E, scripts y
  cobertura REST.
- [ ] 9. Retirar rutas solo con reemplazos desplegables y consumidores
  migrados; conservar salud e imagenes y probar rollback aislado.
- [ ] 10. Ejecutar codegen, typecheck, pruebas de seguridad, integracion y
  E2E; documentar evidencias reales y limitaciones, sin inventar historial.
