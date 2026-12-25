# Bitácora de Uso de IA

## Sesiones de Trabajo

1. **Auditoría Inicial:** Identificación de tests saltados por fallo de conexión a base de datos y falta de documentación obligatoria.
2. **Corrección de Tipado:** Se eliminaron usos de `any` en los tests de auditoría N+1, mejorando la seguridad de tipos del entorno de test.
3. **Análisis N+1:** Se identificó erróneamente una posible vulnerabilidad de N+1 por la importación de `DataLoader`, pero tras la inspección se confirmó que la consulta SQL con JOIN es óptima.
4. **Verificación N+1:** Implementación de un test unitario de resolver (`tests/graphql-n-plus-one.test.ts`) para demostrar mediante espionaje del `pool` que la consulta es única.
5. **Documentación:** Creación de MDs académicos requeridos, ajustando afirmaciones sobre resultados de tests no ejecutados.