# 01 - Endpoint y errores

## Purpose

Publicar la API funcional mediante un contrato GraphQL unico y errores seguros.

### SDL y diseno

El SDL general esta en las specs de cada capacidad; `resetear` y `sembrar`
solo se agregan al schema de test. Apollo sobre Express usa `schema.graphql`,
contexto de sesion, resolvers generados y `formatError` en `seguridad.ts`.
Los servicios conservan consultas parametrizadas. Ver `design.md`, decisiones
1 y 2. Cada CA tiene test HTTP o unitario antes de implementarse.

Para el scaffold del ticket 3, el contrato de referencia aprobado por el equipo
es el siguiente. Sus valores predeterminados de lista no implican que las
demas decisiones de seguridad o la migracion de datos ya esten resueltas.

```graphql
enum TipoProducto { EXPRESO FILTRADO PASTELERIA }
enum EstadoPedido { PENDIENTE EN_PREPARACION LISTO ENTREGADO CANCELADO }
enum Rol { ADMIN BARISTA MOZO CLIENTE }

type Variedad { nombre: String!, descripcion: String! }
type Producto {
  id: ID!
  tipo: TipoProducto!
  nombre: String!
  tamanio: String
  gramosCafe: Int
  variedad: Variedad
  precio: Int!
}
type ItemPedido { producto: Producto!, cantidad: Int!, subtotal: Int! }
type Mesa { id: ID!, numero: Int!, pedidos(estado: EstadoPedido, limit: Int = 20): [Pedido!]! }
type Pedido {
  id: ID!
  mesa: Mesa
  estado: EstadoPedido!
  items: [ItemPedido!]!
  total: Int!
  creadoEn: String!
}
type Resena { id: ID!, autor: String!, texto: String!, puntaje: Int!, creadaEn: String! }
type Usuario { id: ID!, usuario: String!, rol: Rol! }
type ReporteOrigen { origen: String!, unidades: Int!, facturado: Int! }
input FiltroProductos { tipo: TipoProducto, origen: String, texto: String, precioMax: Int }
input ItemPedidoInput { productoId: ID!, cantidad: Int! }
input NuevoPedidoInput { mesaId: Int, items: [ItemPedidoInput!]! }
type Query {
  productos(filtro: FiltroProductos, limit: Int = 20): [Producto!]!
  producto(id: ID!): Producto
  pedido(id: ID!): Pedido
  pedidos(mesaId: Int, estado: EstadoPedido, limit: Int = 20): [Pedido!]!
  resenas(limit: Int = 20): [Resena!]!
  reportePorOrigen(desde: String, hasta: String, limit: Int = 20): [ReporteOrigen!]!
  usuarios(limit: Int = 20): [Usuario!]!
  yo: Usuario
}
type Mutation {
  login(usuario: String!, contrasena: String!): Usuario!
  logout: Boolean!
  crearPedido(input: NuevoPedidoInput!): Pedido!
  cambiarEstadoPedido(id: ID!, estado: EstadoPedido!): Pedido!
  crearResena(texto: String!, puntaje: Int!): Resena!
  cambiarRol(usuarioId: ID!, rol: Rol!): Usuario!
  probarConexion(host: String!): Boolean!
}
```

El scaffold configura `src/graphql/schema.graphql`,
`src/graphql/resolvers/`, `src/graphql/contexto.ts`,
`src/graphql/loaders.ts` y `src/graphql/seguridad.ts`, con Apollo Server 4,
GraphQL 16, GraphQL Code Generator y TypeScript estricto. El contexto usa la
cookie y sesion del TP4. Los resolvers de cada funcionalidad se desarrollan en
sus tickets, con validacion Zod, autorizacion y delegacion a servicios. No se
eliminan rutas existentes hasta que esten migradas y cubiertas; la eliminacion
final corresponde al CA-3, no al scaffold inicial.

## ADDED Requirements

### Requirement: Transporte GraphQL
La API MUST aceptar operaciones por POST /graphql y no aceptar mutaciones GET.

#### Scenario: CA-1 Operacion nombrada por POST
- **GIVEN** una query GraphQL valida y nombrada
- **WHEN** se envia por POST /graphql con JSON y variables
- **THEN** responde con el resultado GraphQL bajo `data`.

#### Scenario: CA-2 Mutacion por GET
- **GIVEN** una mutacion valida
- **WHEN** se intenta ejecutar por GET
- **THEN** se rechaza sin modificar datos.

#### Scenario: CA-3 Excepciones REST
- **GIVEN** la migracion concluida
- **WHEN** se consulta la aplicacion
- **THEN** permanecen GET /api/salud y POST /api/admin/imagenes con sus controles, sin rutas REST funcionales adicionales.

### Requirement: Errores publicos seguros
El servidor MUST expresar errores esperados mediante `errors[].extensions.code`.

#### Scenario: CA-4 Error esperado
- **GIVEN** una entrada invalida, recurso faltante, falta de sesion, rol insuficiente o limite excedido
- **WHEN** se ejecuta la operacion
- **THEN** devuelve respectivamente BAD_USER_INPUT, NOT_FOUND, UNAUTHENTICATED, FORBIDDEN o TOO_MANY_REQUESTS con mensaje legible en castellano.

#### Scenario: CA-5 Error inesperado
- **GIVEN** una excepcion interna
- **WHEN** llega a la respuesta GraphQL
- **THEN** el codigo es INTERNAL_SERVER_ERROR y el mensaje generico no expone SQL, secretos ni stack.

#### Scenario: CA-6 Contrato de test aislado
- **GIVEN** una instancia con NODE_ENV=test o production
- **WHEN** se inspecciona el esquema
- **THEN** `resetear` y `sembrar` solo existen en test y permiten aislar los E2E.

### Requirement: Contrato tipado e infraestructura
La infraestructura MUST derivar los tipos de resolver del SDL y conservar la sesion del TP4.

#### Scenario: CA-7 Regeneracion de tipos
- **GIVEN** el SDL acordado y el proyecto limpio
- **WHEN** se ejecutan `npm run codegen` y `npm run typecheck`
- **THEN** se generan tipos de resolvers compatibles con TypeScript estricto sin errores.

#### Scenario: CA-8 Cobertura del contrato
- **GIVEN** el SDL del scaffold
- **WHEN** se valida contra el contrato de referencia anterior
- **THEN** estan presentes sus enums, tipos, inputs, operaciones, argumentos y nulabilidad.

#### Scenario: CA-9 Contexto de sesion
- **GIVEN** una cookie de sesion valida y otra solicitud sin sesion
- **WHEN** se ejecuta una operacion GraphQL de prueba en cada solicitud
- **THEN** el contexto identifica al usuario en la primera y no lo inventa en la segunda.

#### Scenario: CA-10 Delegacion al dominio
- **GIVEN** un resolver funcional y datos validos
- **WHEN** procesa una operacion que necesita reglas de negocio
- **THEN** delega en los servicios o el dominio existentes sin duplicar calculos ni SQL.

Cada CA se cubre con un test nombrado antes de su implementacion; el test
rojo y la implementacion verde deben tener commits separados. El retiro de
rutas REST solo se verifica cuando sus reemplazos y tests esten terminados.

