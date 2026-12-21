# Reglas para agentes y equipo

## Alcance y stack

- Se migra el TP4 existente, sin descartar sus reglas de negocio ni sus
  correcciones de seguridad. Antes de quitar REST deben existir los reemplazos
  GraphQL y la regresion correspondiente; salud y subida de imagenes se
  conservan segun el enunciado.
- La API final usa TypeScript `strict`, Apollo Server 4, GraphQL 16, Zod,
  DataLoader y tipos de resolvers generados desde el SDL. Usar Vitest,
  Supertest y Playwright en los niveles indicados en el enunciado.
- No introducir `any`, tampoco en resolvers, tests ni codigo generado a mano.
  Validar entradas externas y usar tipos generados o guardas apropiadas.
- Las entradas del usuario nunca se concatenan en SQL ni en documentos
  GraphQL. Usar parametros SQL y variables GraphQL.

## Flujo obligatorio SDD y TDD

1. Redactar la spec y el diseno con OpenSpec, incluyendo criterios numerados
   Dado/Cuando/Entonces, SDL, errores, seguridad y tareas con tests. Otra
   persona del equipo debe revisarlos y aprobarlos en un PR antes de
   implementar. Un borrador o una validacion automatica no es aprobacion.
2. Por cada criterio, escribir primero un test automatizado que lo nombre
   (`CA-n`), ejecutarlo y confirmar que falla por el comportamiento ausente,
   no por una falla de entorno. Conservar evidencia y hacer un commit rojo.
3. Implementar lo minimo y ejecutar el mismo test hasta obtener verde. Hacer
   un commit separado para la implementacion; ejecutar tambien la regresion
   relacionada. Refactorizar solo despues del verde.
4. El agente no modifica ni elimina tests para hacerlos pasar. Si un test es
   incorrecto, primero el equipo corrige y aprueba la spec en un commit propio;
   luego corrige el test con revision, sin aflojar el comportamiento requerido.
5. Una rama por funcionalidad; integrar a `main` mediante PR revisado por otro
   integrante. No hacer commits ni pushes en nombre de una persona sin su
   autorizacion. Registrar las sesiones y el uso de IA exigidos por el TP.

## Seguridad y pruebas

- No debilitar autenticacion, autorizacion, CSRF, limites, validaciones ni
  otras mitigaciones del TP4. Comprobar roles tambien en campos anidados.
- Pruebas y observaciones de seguridad solo en localhost y con datos aislados.
  No automatizar ataques ni apuntar a sistemas externos; las regresiones
  automatizadas deben ser pruebas acotadas y deterministas en entorno de test.
- Nunca incluir credenciales reales, secretos, datos privados ni detalles
  internos de errores en el repositorio, los logs publicos o respuestas.
- No conectar pruebas a una base ajena o compartida: crear una base de test
  aislada y verificar su destino antes de ejecutar pruebas que escriben.
