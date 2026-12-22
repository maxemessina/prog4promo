# 35 - Menú React del TP3

## Purpose

Migrar el menú React de mesa del TP3 para consumir la API GraphQL de Cafetería Origen mediante el módulo cliente acordado, eliminando las solicitudes REST de negocio y adaptando los mocks, las validaciones y las pruebas al contrato GraphQL.

### Diseño y alcance

La migración comprende las consultas de catálogo y pedido, la creación de pedidos, los esquemas Zod específicos por operación y los mocks de MSW 2.

Las operaciones deben ser nombradas, utilizar variables para todos los valores dinámicos y solicitar únicamente los campos utilizados por el frontend.

Se debe conservar el estado del carrito y de los formularios ante errores GraphQL, mostrando mensajes como texto seguro.

Esta actividad es opcional (+10 puntos) y no puede bloquear ni comprometer la entrega de las funcionalidades obligatorias.

## ADDED Requirements

### Requirement: Cliente GraphQL único

El menú React MUST centralizar las operaciones de negocio en el módulo cliente GraphQL acordado.

#### Scenario: CA-1 Operaciones GraphQL nombradas
- **GIVEN** el menú React necesita consultar el catálogo, crear un pedido o consultar un pedido
- **WHEN** ejecuta una operación contra el servidor
- **THEN** utiliza el cliente GraphQL acordado, con operaciones nombradas, variables para los valores dinámicos y selección exclusiva de los campos utilizados.

#### Scenario: CA-2 Sin solicitudes REST de negocio
- **GIVEN** cualquier módulo funcional del menú React
- **WHEN** necesita consultar o modificar información de negocio
- **THEN** utiliza GraphQL y no implementa solicitudes REST paralelas.

### Requirement: Catálogo y pedidos

El menú React MUST consumir las operaciones GraphQL disponibles respetando el SDL.

#### Scenario: CA-3 Consulta del catálogo
- **GIVEN** existen productos registrados
- **WHEN** el usuario ingresa al menú o aplica filtros
- **THEN** consulta `productos` mediante GraphQL y presenta los datos correspondientes.

#### Scenario: CA-4 Creación de pedidos
- **GIVEN** el usuario tiene productos en el carrito y completa los datos requeridos
- **WHEN** confirma el pedido
- **THEN** ejecuta `crearPedido` utilizando las variables y la estructura de `NuevoPedidoInput`, y presenta la confirmación devuelta por el servidor.

#### Scenario: CA-5 Consulta de pedidos
- **GIVEN** el usuario necesita consultar un pedido existente
- **WHEN** solicita sus datos
- **THEN** ejecuta `pedido(id)` mediante GraphQL y presenta los campos utilizados por la interfaz.

### Requirement: Mocks GraphQL con MSW 2

La suite MUST utilizar los handlers GraphQL de MSW 2 en lugar de handlers HTTP REST para las operaciones de negocio.

#### Scenario: CA-6 Consultas y mutaciones simuladas
- **GIVEN** la suite ejecuta una consulta o mutación del menú React
- **WHEN** MSW intercepta la operación
- **THEN** utiliza `graphql.query` o `graphql.mutation` y devuelve respuestas GraphQL con `data` o `errors`, según corresponda.

#### Scenario: CA-7 Respuestas y errores
- **GIVEN** una operación puede finalizar correctamente o producir un error
- **WHEN** se ejecutan las pruebas
- **THEN** los mocks representan ambos resultados respetando la estructura de respuesta GraphQL.

### Requirement: Validaciones Zod por operación

El frontend MUST validar las respuestas y variables de cada operación mediante esquemas Zod específicos.

#### Scenario: CA-8 Validación de respuestas
- **GIVEN** una operación GraphQL devuelve datos
- **WHEN** el frontend procesa la respuesta
- **THEN** valida los campos utilizados mediante el esquema Zod correspondiente a esa operación.

#### Scenario: CA-9 Validación de variables y errores
- **GIVEN** una operación recibe variables inválidas o devuelve datos que no cumplen el esquema
- **WHEN** se procesa la operación
- **THEN** detecta el error y evita presentar datos inválidos como una respuesta exitosa.

### Requirement: Conservación del estado y presentación segura

El frontend MUST conservar los datos ingresados ante errores y mostrar mensajes como texto seguro.

#### Scenario: CA-10 Error durante una operación
- **GIVEN** el usuario tiene productos en el carrito o datos ingresados en un formulario
- **WHEN** una operación GraphQL devuelve errores o falla la comunicación
- **THEN** informa el error sin perder el carrito ni los datos del formulario.

#### Scenario: CA-11 Mensajes seguros
- **GIVEN** el servidor devuelve un mensaje de error
- **WHEN** el frontend lo presenta
- **THEN** lo representa como texto y no interpreta contenido HTML.

### Requirement: Validación TDD y carácter opcional

La implementación MUST respetar el proceso TDD y no comprometer las funcionalidades obligatorias.

#### Scenario: CA-12 Aprobación previa de la especificación
- **GIVEN** la especificación contiene los escenarios, operaciones, variables, estados y errores esperados
- **WHEN** se solicita iniciar la implementación
- **THEN** existe aprobación de otro integrante mediante PR antes de escribir tests o implementar.

#### Scenario: CA-13 Ciclo rojo y verde
- **GIVEN** la especificación fue aprobada
- **WHEN** se desarrolla cada criterio de aceptación
- **THEN** se escribe primero el test, se comprueba que falla por el comportamiento ausente, se conserva evidencia y luego se implementa el cambio mínimo hasta que el mismo test pase.

#### Scenario: CA-14 Diferir el alcance opcional
- **GIVEN** quedan funcionalidades obligatorias abiertas o la actividad amenaza el cierre de la entrega
- **WHEN** se evalúa continuar con esta migración
- **THEN** se difiere el trabajo opcional sin afectar la entrega base ni sus criterios de aceptación.

## Decisiones pendientes de aprobación

- Confirmar el módulo cliente GraphQL que utilizará el frontend React.
- Confirmar la correspondencia entre los flujos actuales del menú y las operaciones disponibles en el SDL.
- Acordar los campos exactos que necesita cada pantalla para las consultas `productos` y `pedido`.
- Confirmar la estructura de variables de `crearPedido` y los datos requeridos por el formulario actual.
- Acordar los esquemas Zod específicos para las respuestas y variables de cada operación.
- Confirmar la cobertura de MSW 2 para respuestas exitosas y errores GraphQL.
- Definir cómo se cargará y accederá desde React al cliente GraphQL existente, reutilizando window.consultar sin duplicar la lógica de solicitudes, CSRF y manejo de errores.

## Proceso TDD obligatorio

Para cada criterio de aceptación de frontend:

1. **SPEC APROBADA:** obtener aprobación de otro integrante mediante PR.
2. **TEST ROJO:** escribir primero el test automatizado y comprobar que falla por el comportamiento ausente o incorrecto. Guardar evidencia.
3. **TEST VERDE:** implementar el cambio mínimo y ejecutar nuevamente el mismo test, además de la suite relacionada.
4. **REFACTOR:** opcional, únicamente con la suite verde.