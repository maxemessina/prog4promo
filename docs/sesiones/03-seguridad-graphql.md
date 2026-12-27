# Sesión 03 — Auditoría de seguridad GraphQL (fallas 25–32 y regresiones TP4)

- **Tipo:** Revisión y pruebas de seguridad en entorno local aislado
- **Tickets involucrados:** `TFGCO-8` (seguridad GraphQL 25–32), `TFGCO-17`
  (retiro seguro REST y controles estáticos) y `TFGCO-16` (reflexiones).
- **Alcance ético:** Todas las comprobaciones se ejecutaron contra `localhost` y
  contenedores Docker efímeros aislados (`origen_e2e`), sin automatizar ataques
  ni apuntar a sistemas externos.

## Resumen del intercambio (sanitizado)

1. **Usuario → Agente:** Verificar el cierre de `TFGCO-18` y `TFGCO-8` (fallas
   25–32), comprobar si quedaban brechas de autorización en campos anidados y
   validar la batería de seguridad completa tras retirar REST.
2. **Auditoría de `TFGCO-8` (`fix/tfgco-8-pendiente`, commit `2d7ad18`):**
   - Se confirmó que `tests/graphql-autorizacion-campos.test.ts` cubre `CA-3`
     (falla 30): la ruta pública `pedido(id) { mesa { pedidos { id } } }`
     rechaza a anónimos (`UNAUTHENTICATED`) y clientes (`FORBIDDEN`) antes de
     invocar el DataLoader, permite a `mozo`/`barista`/`admin`, y no comparte
     caché de DataLoader entre usuarios.
   - Se verificaron en verde todas las suites de las fallas 25 a 32:
     - Falla 25 (introspección): `tests/graphql-introspeccion.test.ts` (11/11)
     - Falla 26 (alias y fuerza bruta): `tests/graphql-alias.test.ts` (3/3),
       `tests/graphql-alias-login.test.ts` (1/1),
       `tests/graphql-rate-limit-compartido.test.ts` (1/1)
     - Falla 27 (profundidad ≤ 6): `tests/graphql-profundidad.test.ts` (2/2),
       `tests/graphql-profundidad-bordes.test.ts` (3/3)
     - Falla 28 (complejidad ≤ 5000 y `limit` 1..100):
       `tests/graphql-complejidad.test.ts` (2/2),
       `tests/graphql-complejidad-bordes.test.ts` (3/3),
       `tests/graphql-limites-lista.test.ts` (6/6),
       `tests/graphql-limites-lista-bordes.test.ts` (6/6)
     - Falla 29 (batching HTTP rechazado): `tests/graphql-batching-http.test.ts` (4/4)
     - Falla 30 (autorización por campo): `tests/graphql-autorizacion-campos.test.ts` (6/6)
     - Falla 31 (sin sugerencias de esquema): `tests/graphql-sugerencias.test.ts` (6/6)
     - Falla 32 (límite de cuerpo 100 KB): `tests/graphql-tamano.test.ts` (2/2),
       `tests/graphql-tamano-bordes.test.ts` (4/4)
     - CSRF y transporte: `tests/graphql-csrf*.test.ts` + `csrf-middleware` (26/26)
3. **Verificación tras el retiro de REST (`TFGCO-17`):**
   - `scripts/check-security.ts` se actualizó para inspeccionar los resolvers y
     servicios GraphQL que reemplazaron a los archivos retirados en `src/routes/`,
     conservando los **37/37 controles críticos** en verde sin relajar ninguna regla.
   - En Docker aislado (`origen_e2e`), `npm run test:seguridad` ejecutó tanto los
     **31 tests** de la batería TP4 migrada a GraphQL (SQLi, XSS, CSRF,
     validación, subida de imágenes, sesiones/bcrypt, escalada de privilegios,
     inyección de comandos y cabeceras Helmet) como los **119 tests** de la
     batería GraphQL (`test:seguridad:graphql`), finalizando con **0 fallas**.
4. **Consolidación documental:** Se actualizaron `SEGURIDAD-GRAPHQL.md` (con las
   8 reflexiones en el formato del TP) y `USO-DE-IA.md` con los errores reales
   detectados y corregidos.
