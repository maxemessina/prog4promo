# 37 - Retiro seguro de REST

## Purpose

Completar TFGCO-17 solo despues de migrar y verificar clientes y contratos.
Este documento es un borrador pendiente de revision y aprobacion.

## ADDED Requirements

### Requirement: Migracion verificable antes del retiro

El equipo MUST inventariar consumidores internos y externos conocidos, mapear
cada funcionalidad a un reemplazo equivalente y conservar cobertura revisada
antes de retirar rutas. Las specs 08 y 34 MUST actualizarse tras la aprobacion
para reflejar el bootstrap CSRF nuevo. Para capacidades sin reemplazo, el
equipo MUST aprobar explicitamente su retirada o acordar primero un contrato;
la ausencia de un cliente conocido no constituye aprobacion por si sola.

#### Scenario: CA-17 Consumidor sin migrar
- **GIVEN** una ruta REST funcional con un cliente conocido o cobertura aun sin reemplazo
- **WHEN** se prepara el retiro
- **THEN** la ruta permanece disponible y el pendiente se registra; no se declara completado el CA-5 de TFGCO-17.

#### Scenario: CA-18 Funcionalidades migradas
- **GIVEN** clientes, contratos y pruebas revisados, incluidos panel, React, bundle servido, fixtures E2E, scripts y consumidores externos conocidos
- **WHEN** se revisa el inventario previo al retiro
- **THEN** cada capacidad REST tiene su reemplazo GraphQL verificado o su retirada expresamente aprobada, y cada uso tiene su migracion verificada o excepcion aprobada.

### Requirement: Contrato HTTP final

Al finalizar MUST permanecer solo `GET /api/salud` y
`POST /api/admin/imagenes` bajo la API REST; el resto de rutas funcionales
REST MUST dejar de estar disponible. Los recursos estaticos y `/graphql` no
son endpoints de la API REST bajo `/api`.

#### Scenario: CA-19 Rutas finales
- **GIVEN** la migracion completa y todos los consumidores conocidos migrados
- **WHEN** se prueban los metodos de las rutas REST previamente existentes
- **THEN** solo salud e imagenes responden como API REST, con sus controles; las demas rutas y metodos no ejecutan funcionalidad.

#### Scenario: CA-20 Regresion integral y rollback
- **GIVEN** la version final en un entorno de prueba aislado
- **WHEN** se ejecutan pruebas HTTP, clientes, seguridad, suite existente y E2E, y se ensaya el rollback compatible
- **THEN** pasan los flujos de sesion, pedidos, resenas, panel, reportes e imagenes y el rollback no pierde datos.
