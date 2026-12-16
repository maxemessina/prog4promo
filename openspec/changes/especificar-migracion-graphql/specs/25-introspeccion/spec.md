# 25 - Introspeccion en produccion

## Purpose

Reducir la exposicion del esquema administrativo en el entorno de produccion.

### SDL y diseno

Sin cambios al SDL funcional. Configurar Apollo segun entorno y probar por
HTTP ambos entornos; el rechazo no revela detalles internos. Una operacion
ordinaria valida sigue funcionando. Test de seguridad por cada CA en localhost.

## ADDED Requirements

### Requirement: Introspeccion restringida
El servidor MUST deshabilitar introspeccion y Sandbox o Playground en produccion.

#### Scenario: CA-1 Produccion
- **GIVEN** NODE_ENV=production
- **WHEN** se solicita introspeccion o una interfaz interactiva de GraphQL
- **THEN** se rechaza la introspeccion y no se sirve Sandbox ni Playground.

#### Scenario: CA-2 Desarrollo
- **GIVEN** NODE_ENV=development y configuracion de desarrollo habilitada
- **WHEN** se solicita introspeccion
- **THEN** se permite para desarrollar sin afectar produccion.

