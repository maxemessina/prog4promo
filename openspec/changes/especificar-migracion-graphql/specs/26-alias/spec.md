# 26 - Alias e intentos de login

## Purpose

Evitar que una sola peticion agrupe intentos de login y evada el limite del TP4.

### SDL y diseno

No cambia el SDL de login de `08-sesion`. `seguridad.ts` cuenta alias durante
validacion; resolver de login aplica el limite existente por IP/cuenta por
intento ejecutado, incluso con alias. Como `login` devuelve `Usuario!`, un
error de autenticacion propaga null a la raiz y detiene los campos posteriores
de esa mutacion; los alias no ejecutados no son intentos. La cifra de alias
es propuesta sujeta a revision. Tests CA-1 a CA-4 locales con reloj
controlado; sin scripts de ataque.

## ADDED Requirements

### Requirement: Limites por operacion e intento
El servidor MUST limitar alias y contar cada intento fallido de login.

#### Scenario: CA-1 Limite de alias
- **GIVEN** un maximo propuesto de 10 alias por operacion, contando fragmentos expandidos
- **WHEN** llega una operacion con 10 alias o con 11
- **THEN** admite la primera y rechaza la segunda antes de resolverla con BAD_USER_INPUT.

#### Scenario: CA-2 Intentos independientes
- **GIVEN** el limite existente de 5 fallos en 15 minutos por IP y por cuenta
- **WHEN** se ejecutan intentos fallidos en solicitudes sucesivas, con o sin alias
- **THEN** cada fallo ejecutado cuenta individualmente y, tras 5 fallos para la IP o cuenta, el siguiente intento devuelve TOO_MANY_REQUESTS.

#### Scenario: CA-3 Datos no expuestos
- **GIVEN** un intento bloqueado o rechazado por alias
- **WHEN** se inspecciona el error publico
- **THEN** no contiene contrasenas, tokens ni datos internos.

#### Scenario: CA-4 Fallo de login con alias
- **GIVEN** una mutacion con varios campos login identificados por alias
- **WHEN** uno de los intentos ejecutados falla y devuelve UNAUTHENTICATED
- **THEN** la respuesta contiene el error, la mutacion termina y los alias posteriores no se ejecutan ni cuentan como intentos.

