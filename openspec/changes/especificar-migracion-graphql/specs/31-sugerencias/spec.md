# 31 - Sugerencias de esquema

## Purpose

Evitar que errores de validacion revelen nombres del esquema en produccion.

### SDL y diseno

Sin cambios al SDL. Configurar validacion/formateo de Apollo por entorno en
`seguridad.ts`; errores esperados de validacion usan BAD_USER_INPUT. Tests
aislados CA-1 y CA-2; no confundir con deshabilitar introspeccion de falla 25.

## ADDED Requirements

### Requirement: Ocultar sugerencias
Los errores de validacion MUST omitir sugerencias de campos en produccion.

#### Scenario: CA-1 Nombre incorrecto en produccion
- **GIVEN** NODE_ENV=production y un nombre de campo inexistente parecido a uno administrativo
- **WHEN** se valida la query
- **THEN** el error no sugiere nombres existentes, ni filtra esquema o stack.

#### Scenario: CA-2 Desarrollo
- **GIVEN** NODE_ENV=development
- **WHEN** se valida un campo inexistente
- **THEN** se devuelve un error de validacion comprensible sin exponer stack ni datos secretos.

