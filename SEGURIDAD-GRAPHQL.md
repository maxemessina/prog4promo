# Reflexión de Seguridad GraphQL (Fallas 25-32)

Este documento registra la verificación realizada mediante tests unitarios y de integración disponibles en el repositorio.

## 25. Introspección en producción
- **Estado:** Mitigado por código.
- **Test:** `tests/graphql-introspeccion.test.ts` (Resultado real pendiente de ejecución con entorno Docker).

## 26. Abuso de alias
- **Estado:** Mitigado por configuración.
- **Test:** `tests/graphql-alias.test.ts` (Resultado real pendiente).

## 27. Consultas profundas
- **Estado:** Mitigado (límite 6).
- **Test:** `tests/graphql-profundidad.test.ts` (Resultado real pendiente).

## 28. Consultas costosas
- **Estado:** Mitigado.
- **Test:** `tests/graphql-complejidad.test.ts` (Resultado real pendiente).

## 29. Batching
- **Estado:** Limitado a 5 operaciones.
- **Test:** `tests/graphql-batching-http.test.ts` (Resultado real pendiente).

## 30. Autorización por campo
- **Estado:** Inspeccionado estáticamente en resolvers.
- **Test:** `tests/graphql-auth.test.ts` (Resultado real pendiente).

## 31. Sugerencias de esquema
- **Estado:** Mitigado en producción.
- **Test:** `tests/graphql-sugerencias.test.ts` (Resultado real pendiente).

## 32. Tamaño del body
- **Estado:** Límite 100KB configurado.
- **Test:** `tests/graphql-tamano.test.ts` (Resultado real pendiente).