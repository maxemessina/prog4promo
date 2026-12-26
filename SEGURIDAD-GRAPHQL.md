# Reflexión de seguridad GraphQL: fallas 25–32

Este registro describe las defensas presentes y la evidencia automatizada de
la base `dev`. No sustituye las observaciones manuales en localhost ni demuestra
por sí solo que se haya seguido TDD: esas evidencias deben conservarse por
separado. La verificación de este documento ejecutó los tests indicados para
25–29, 31 y 32, además de los tests de CSRF, sin una base de datos real.

## 25. Introspección en producción

La introspección puede exponer el esquema completo. Apollo la deshabilita en
producción por defecto; no equivale a controlar el acceso a los datos.
`tests/graphql-introspeccion.test.ts` verifica los comportamientos de producción
y de desarrollo. Conviene volver a comprobarlo al actualizar Apollo.

## 26. Abuso de alias

Muchos alias pueden multiplicar el trabajo de una solicitud. La validación
admite hasta 10 por operación, contando fragmentos. Los tests
`tests/graphql-alias.test.ts` y `tests/graphql-alias-login.test.ts` comprueban
el límite y el caso de login. El límite no sustituye al control de complejidad
ni a la limitación de intentos.

## 27. Consultas profundas

Las relaciones anidadas permiten aumentar el trabajo del servidor. Se limita
la profundidad a 6 campos, incluidos los alcanzados mediante fragmentos.
`tests/graphql-profundidad.test.ts` y `tests/graphql-profundidad-bordes.test.ts`
cubren el límite y casos con fragmentos.

## 28. Consultas costosas

Una consulta poco profunda también puede pedir listas grandes. El cálculo de
complejidad usa un presupuesto de 5000 y multiplicadores para listas; los
límites de lista aceptados van de 1 a 100. La regresión automatizada está en
`tests/graphql-complejidad.test.ts`. El presupuesto es una estimación, no una
medición real de tiempo o carga.

## 29. Batching HTTP

Agrupar operaciones en un arreglo puede eludir controles aplicados por
solicitud. El endpoint rechaza completamente los arreglos HTTP; no admite
lotes de cinco operaciones. `tests/graphql-batching-http.test.ts` cubre ese
rechazo. Esto es independiente de DataLoader, que agrupa consultas internas.

## 30. Autorización por campo

Que un objeto sea accesible no implica que todas sus relaciones lo sean.
El resolver `Mesa.pedidos` exige sesión y rol mozo, barista o admin antes de
usar DataLoader. `tests/graphql-auth.test.ts` cubre autenticación, pero no
demuestra por sí solo esta relación anidada: queda pendiente integrar y
ejecutar la regresión específica de autorización anidada de TFGCO-8. También
debe comprobarse el aislamiento con datos reales en un entorno de prueba.

## 31. Sugerencias de esquema

Los mensajes de validación pueden revelar nombres del esquema. Se reemplazan
los errores de sintaxis y validación por un mensaje genérico.
`tests/graphql-sugerencias.test.ts` comprueba la ausencia de sugerencias. Esto
no impide inferir información a partir de otras respuestas.

## 32. Tamaño del cuerpo HTTP

El endpoint aplica un límite de 100 KiB (102400 bytes) al cuerpo para reducir
el consumo de memoria antes de ejecutar GraphQL. `tests/graphql-tamano.test.ts`
comprueba el límite y el rechazo de 102401 bytes. El límite no sustituye a los
controles de profundidad y complejidad.

## Pendiente para la entrega

- Registrar las observaciones manuales exigidas por el TP, solo en localhost y
  con datos aislados; no presentar los tests automatizados como observaciones
  manuales.
- Adjuntar la evidencia real de revisión de specs y de los ciclos rojo/verde
  por criterio. No inventar commits o resultados históricos.
- Integrar y verificar la cobertura específica pendiente de autorización
  anidada y aislamiento con una base de prueba real.
