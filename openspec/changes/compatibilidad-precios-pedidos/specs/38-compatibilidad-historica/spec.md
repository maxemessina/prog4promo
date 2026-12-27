# 38 - Compatibilidad de datos existentes

## ADDED Requirements

### Requirement: Diagnostico sin modificar historicos

El equipo MUST comprobar con aritmetica exacta los productos activos, los
productos inactivos vinculados a pedidos y los importes historicos expuestos
por GraphQL. El diagnostico MUST ser de solo lectura y no publicar datos
privados. El diagnostico MUST NOT redondear, borrar ni modificar registros
automaticamente.

#### Scenario: CA-1 Incompatibilidades en copia aislada
- **GIVEN** productos activos e inactivos vinculados a pedidos y pedidos con importes representables y no representables
- **WHEN** se ejecuta el diagnostico sobre una copia aislada
- **THEN** identifica cada categoria incompatible, conserva todos los valores y no usa precios actuales para recalcular historicos.

#### Scenario: CA-2 Limites UTF-16 y subtotales historicos
- **GIVEN** textos con caracteres que ocupan dos unidades UTF-16 y un precio unitario historico fraccionario cuyo subtotal es entero
- **WHEN** se comprueban los limites de texto y la representabilidad del subtotal
- **THEN** se cuentan las unidades UTF-16 correctamente y no se marca incompatible ese subtotal solo por ser fraccionario el precio unitario.

### Requirement: Corte coordinado y decision explicita

Las nuevas escrituras de producto y el retiro REST MUST permanecer bloqueados
hasta que el equipo revise las incompatibilidades, acuerde su tratamiento,
verifique la migracion de esquema y compruebe nuevamente el entorno de
destino con todos los escritores relevantes controlados. El equipo MUST NOT inferir
compatibilidad de produccion a partir de fixtures.

#### Scenario: CA-3 Datos incompatibles o escritor no controlado
- **GIVEN** una incompatibilidad sin decision verificada o un escritor capaz de introducir otra despues de la auditoria
- **WHEN** se prepara el despliegue y retiro REST
- **THEN** se posponen las nuevas escrituras y el retiro, sin modificar historicos.

#### Scenario: CA-4 Verificacion antes del corte
- **GIVEN** escritores identificados y detenidos durante una ventana coordinada, migracion probada e incompatibilidades efectivamente resueltas con decisiones aprobadas
- **WHEN** se repite el diagnostico en el entorno autorizado y los escritores que se habilitan respetan el contrato
- **THEN** el diagnostico debe ser limpio y el equipo dispone de evidencia para autorizar el siguiente paso sin afirmar que el ticket completo ya termino.
