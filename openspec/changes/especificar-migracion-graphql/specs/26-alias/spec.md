# 26 - Alias e intentos de login

## Purpose

Evitar que una sola peticion agrupe intentos de login y evada el limite del TP4.

### SDL y diseno

No cambia el SDL de login de `08-sesion`. `seguridad.ts` cuenta alias durante
validacion; resolver de login aplica el limite existente por IP/cuenta por
intento, incluso con alias. La cifra de alias es propuesta sujeta a revision.
Tests CA-1 a CA-3 locales con reloj controlado; sin scripts de ataque.

## ADDED Requirements

### Requirement: Limites por operacion e intento
El servidor MUST limitar alias y contar cada intento fallido de login.

#### Scenario: CA-1 Limite de alias
- **GIVEN** un maximo propuesto de 10 alias por operacion, contando fragmentos expandidos
- **WHEN** llega una operacion con 10 alias o con 11
- **THEN** admite la primera y rechaza la segunda antes de resolverla con BAD_USER_INPUT.

#### Scenario: CA-2 Intentos independientes
- **GIVEN** el limite existente de 5 fallos en 15 minutos por IP y cuenta
- **WHEN** varios campos login con alias fallan en una misma peticion
- **THEN** cada fallo cuenta individualmente y al superar el limite el siguiente devuelve TOO_MANY_REQUESTS.

#### Scenario: CA-3 Datos no expuestos
- **GIVEN** un intento bloqueado o rechazado por alias
- **WHEN** se inspecciona el error publico
- **THEN** no contiene contrasenas, tokens ni datos internos.

