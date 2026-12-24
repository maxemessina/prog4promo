# Comparativa: REST vs GraphQL

## Migración de Cafetería Origen

La migración centraliza la API en `POST /graphql`.

### Comparativa Técnica
- **Códigos HTTP:** REST utiliza códigos de estado semánticos (404, 403). GraphQL utiliza 200 OK predominantemente, delegando el manejo de errores al cuerpo de la respuesta mediante `extensions.code`.
- **Subida de archivos:** Se mantiene `POST /api/admin/imagenes` como ruta REST específica, según lo definido en la consigna original.
- **Rendimiento:** GraphQL centraliza la resolución de datos evitando el N+1.

*Medición DevTools: La comparación del número de peticiones de red entre REST y GraphQL en la pantalla de pedidos queda marcada como pendiente de validación en entorno con Docker.*