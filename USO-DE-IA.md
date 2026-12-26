# Bitácora de Uso de IA

## Sesiones de Trabajo

1. **Auditoría Inicial:** Identificación de tests saltados por fallo de conexión a base de datos y falta de documentación obligatoria.
2. **Corrección de Tipado:** Se eliminaron usos de `any` en los tests de auditoría N+1, mejorando la seguridad de tipos del entorno de test.
3. **Análisis N+1:** Se identificó erróneamente una posible vulnerabilidad de N+1 por la importación de `DataLoader`, pero tras la inspección se confirmó que la consulta SQL con JOIN es óptima.
4. **Verificación N+1:** Implementación de un test unitario de resolver (`tests/graphql-n-plus-one.test.ts`) para demostrar mediante espionaje del `pool` que la consulta es única.
5. **Documentación:** Creación de MDs académicos requeridos, ajustando afirmaciones sobre resultados de tests no ejecutados.

Las notas anteriores son un registro resumido sin enlaces por entrada; no
demuestran por sí solas el orden de TDD ni sustituyen las sesiones exportadas.

## Entradas verificables

Las solicitudes se resumen sin credenciales ni datos privados. Los enlaces y
commits permiten revisar el resultado; no prueban por sí solos que una spec
se hubiera aprobado antes de implementar. Los commits fueron realizados por
las personas que figuran en Git y conservan sus metadatos originales.

### 1. Profundidad GraphQL (falla 27)

- **Pedido:** continuar con el límite de profundidad y conservar rojo y verde.
- **Respuesta:** el asistente preparó una prueba para consultas demasiado
  profundas y después una validación de profundidad máxima.
- **Riesgo y detección:** sin un límite, una consulta anidada puede exigir
  demasiado trabajo; el test registra la condición antes del cambio.
- **Corrección y evidencia:** `dc3c567` incorpora la prueba roja y `9b797c3`
  el límite y pruebas de bordes. Ver `tests/graphql-profundidad.test.ts` y
  `tests/graphql-profundidad-bordes.test.ts`.

### 2. Batching HTTP (falla 29)

- **Pedido:** comprobar el rechazo de lotes HTTP sin romper operaciones
  individuales.
- **Respuesta:** el asistente preparó pruebas HTTP y ajustó la respuesta
  pública de rechazo.
- **Riesgo y detección:** rechazar un lote sin un error controlado y sin
  comprobar que no se ejecutan resolvers deja el contrato insuficientemente
  verificado. La prueba distingue arreglos de solicitudes individuales.
- **Corrección y evidencia:** `8853434` agrega las pruebas y `88908f0`
  rechaza los lotes con un error seguro. Ver
  `tests/graphql-batching-http.test.ts`.

### 3. Revisión crítica del TDD de reseñas

- **Pedido:** revisar el TDD del PR de sesión y reseñas sin fabricar historia.
- **Respuesta:** se separó la evidencia verificable de los tests de regresión
  agregados después de que ya existía funcionalidad en `dev`.
- **Error y detección:** se había presentado un rojo artificial; cambiar una
  expectativa para forzar una falla no demuestra TDD. La revisión de commits
  y del estado previo permitió identificar esa limitación.
- **Corrección y evidencia:** el [PR #24](https://github.com/maxemessina/prog4promo/pull/24)
  documenta un rojo y verde para conservar texto (`3e4339e` y `f314162`) y
  aclara que no demuestra TDD completo para cada criterio de backend.

### 4. Sesión del menú React y CSRF

- **Pedido:** revisar el PR del menú y corregir únicamente lo necesario.
- **Respuesta:** el asistente reprodujo el flujo de sesión y corrigió la
  renovación del token en el cliente compartido.
- **Riesgo y detección:** después del login podía reutilizarse un token del
  contexto anterior y fallar la siguiente mutación. Las pruebas de sesión
  incorporadas en `727e163` reprodujeron el problema.
- **Corrección y evidencia:** `269b506` invalida el token tras la mutación;
  ambos commits están en el [PR #26](https://github.com/maxemessina/prog4promo/pull/26).

### 5. Revisión de la migración del token CSRF

- **Pedido:** continuar TFGCO-17 respetando specs aprobadas y TDD.
- **Respuesta:** el asistente preparó el contrato del bootstrap GraphQL y
  luego pruebas rojas para los CA-12 y CA-14.
- **Error y detección:** al continuar, el asistente detectó que había omitido
  actualizar las specs anteriores: algunas pruebas seguían exigiendo el
  endpoint REST previo. Aprobar la propuesta nueva no actualiza esos textos
  ni convierte automáticamente las pruebas antiguas en correctas.
- **Corrección y evidencia:** el [PR #28](https://github.com/maxemessina/prog4promo/pull/28)
  aprobó la propuesta; el [PR #29](https://github.com/maxemessina/prog4promo/pull/29)
  actualiza las specs 08 y 34 y figura fusionado sin revisión registrada en
  GitHub al redactar esta entrada; falta verificar la aprobación requerida.
  Los commits `4f9a4be` y `618e271`, en la rama de integración de TFGCO-17,
  contienen pruebas rojas; la implementación verde todavía no está demostrada.

## Evidencia pendiente

- Exportar al menos tres sesiones reales, eliminando datos sensibles, para
  revisión de spec, TDD y seguridad.
- Completar la reflexión sobre otras respuestas incorrectas con fuentes
  comprobables y revisar la rúbrica de autoría con el equipo.