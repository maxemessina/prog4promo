# 35 - Panel administrativo restante

## Purpose

Definir los contratos propuestos para migrar las funcionalidades pendientes
del panel sin exponer datos administrativos ni perder informacion de negocio.
Este documento es un borrador sujeto a aprobacion.

### SDL propuesto

```graphql
input DatosProductoAdminInput {
  nombre: String!
  tipo: TipoProducto!
  variedad: String
  tamanio: String
  gramosCafe: Int
  precioBase: String!
  precioPorGramo: String!
  descripcion: String!
}

type ProductoAdministrable {
  id: ID!
  nombre: String!
  tipo: TipoProducto!
  variedad: String
  tamanio: String
  gramosCafe: Int
  precioBase: String!
  precioPorGramo: String!
  descripcion: String!
  precio: Int!
}

type ProductoMasVendidoAdmin {
  id: ID!
  nombre: String!
  tipo: TipoProducto!
  unidades: String!
}
type CantidadPorTipoAdmin { tipo: TipoProducto!, unidades: String! }
type ResumenVentasAdmin {
  facturado: String!
  pedidos: String!
  ticketPromedio: String!
  masVendido: ProductoMasVendidoAdmin
  cantidadPorTipo: [CantidadPorTipoAdmin!]!
}
type VentaVariedadAdmin {
  productoId: ID!
  variedad: String!
  nombre: String!
  unidades: String!
  total: String!
}
type DiagnosticoAdmin { mensaje: String!, version: String! }

extend type Query {
  productosAdmin(despuesId: ID, limit: Int = 20): [ProductoAdministrable!]!
  resumenVentasAdmin: ResumenVentasAdmin!
  ventasVariedadAdmin(variedad: String!, despuesProductoId: ID, limit: Int = 20): [VentaVariedadAdmin!]!
  diagnosticoAdmin: DiagnosticoAdmin!
}
extend type Mutation {
  crearProductoAdmin(input: DatosProductoAdminInput!): ProductoAdministrable!
  actualizarProductoAdmin(id: ID!, input: DatosProductoAdminInput!): ProductoAdministrable!
  desactivarProductoAdmin(id: ID!): Boolean!
  cambiarMiContrasena(nueva: String!): Boolean!
}
```

Los textos decimales de salida representan exactamente los valores de la
consulta, sin notacion exponencial ni redondeo adicional. La entrada monetaria
acepta decimales no negativos con hasta dos decimales y rango
`NUMERIC(10,2)`. El limite de listas es de 1 a 100 y los IDs deben ser
enteros positivos validos para la base. Los campos editables se validan con
Zod: nombre no vacio, tipo permitido, gramos entero no negativo cuando se
informa y textos acotados; no se interpretan como SQL ni HTML. Los limites
concretos de longitud deben acordarse en la revision antes de implementar.

## ADDED Requirements

### Requirement: Autorizacion y errores administrativos

Cada operacion administrativa propuesta MUST requerir ADMIN y conservar los
controles de mutacion de la spec 08. Errores esperados MUST usar los codigos
GraphQL de la spec 01; los internos MUST ser genericos y no revelar secretos.

#### Scenario: CA-1 Autorizacion para cada operacion
- **GIVEN** solicitudes anonimas y de CLIENTE, MOZO, BARISTA y ADMIN
- **WHEN** cada contexto ejecuta cada query y mutacion administrativa nueva
- **THEN** solo ADMIN accede; anonimo recibe UNAUTHENTICATED y los otros roles FORBIDDEN, sin leer o modificar datos protegidos.

#### Scenario: CA-2 Entrada o recurso invalido
- **GIVEN** IDs, limites, importes o datos de producto invalidos, un nombre duplicado o un producto inexistente
- **WHEN** ADMIN ejecuta la operacion correspondiente
- **THEN** recibe BAD_USER_INPUT para entradas y duplicados o NOT_FOUND para el recurso ausente, sin cambios parciales ni detalles internos.

### Requirement: Gestion de productos

El panel MUST gestionar productos con variables GraphQL, preservar los campos
editables y usar las reglas existentes de precios y baja logica.

#### Scenario: CA-3 Listado completo y edicion
- **GIVEN** mas de 20 productos activos con campos editables diferentes
- **WHEN** ADMIN recorre las paginas y selecciona uno para editar
- **THEN** ve todos una sola vez en orden de ID y el formulario se completa con sus datos de base y descripcion, no solo con su precio calculado.

#### Scenario: CA-4 Alta y actualizacion
- **GIVEN** datos validos de un producto nuevo o existente
- **WHEN** ADMIN guarda el formulario correspondiente
- **THEN** la mutacion persiste los campos, el catalogo refleja el cambio y el precio se obtiene de la regla de dominio existente.

#### Scenario: CA-5 Baja logica
- **GIVEN** un producto activo vinculado a pedidos historicos
- **WHEN** ADMIN confirma su baja
- **THEN** deja de aparecer en el catalogo activo sin borrar el producto ni los pedidos historicos.

### Requirement: Resumen y reportes equivalentes

Los reportes MUST mantener el alcance temporal y las agrupaciones de los
servicios REST actuales, con acceso solo ADMIN.

#### Scenario: CA-6 Indicadores y ausencia de ventas
- **GIVEN** una base con ventas de distintos productos y otra sin pedidos
- **WHEN** ADMIN consulta el resumen
- **THEN** facturacion, cantidad de pedidos, promedio, unidades por tipo y mas vendido coinciden con los calculos existentes; sin pedidos devuelve ceros, lista vacia y mas vendido null.

#### Scenario: CA-7 Detalle por variedad
- **GIVEN** ventas de mas de 20 productos de una variedad permitida y otras variedades
- **WHEN** ADMIN recorre todas las paginas de esa variedad
- **THEN** obtiene una fila por producto con sus unidades y total historicos sin omisiones ni duplicados y sin incluir otras variedades.

#### Scenario: CA-8 Variedad no permitida y empate
- **GIVEN** una variedad fuera de Brasil, Colombia y Etiopía o productos empatados en unidades vendidas
- **WHEN** ADMIN solicita el detalle o el mas vendido
- **THEN** la variedad no permitida produce lista vacia y el empate elige el menor ID.

### Requirement: Contrasena y diagnostico

El cambio MUST afectar solo a la cuenta de la sesion y el diagnostico MUST
contener exclusivamente informacion general segura.

#### Scenario: CA-9 Cambio de contrasena propia
- **GIVEN** ADMIN autenticado y una contrasena nueva valida no vacia
- **WHEN** solicita cambiar su contrasena
- **THEN** solo cambia su propia cuenta mediante el servicio seguro, devuelve true sin credenciales ni hash y el proximo login acepta la nueva contrasena.

#### Scenario: CA-10 Diagnostico seguro
- **GIVEN** ADMIN autenticado
- **WHEN** consulta el diagnostico
- **THEN** recibe mensaje y version generales, sin configuracion interna, credenciales ni stack.

### Requirement: Interfaz y manejo de errores

El panel MUST utilizar operaciones nombradas y variables mediante el cliente
compartido, presentar texto de manera segura y conservar formularios fallidos.

#### Scenario: CA-11 Resultado o error del servidor
- **GIVEN** un formulario administrativo completado
- **WHEN** la operacion termina correctamente o devuelve un error GraphQL, incluso con HTTP 200
- **THEN** muestra el resultado real de forma segura, conserva los datos ante error y no anuncia exito ni muestra datos desactualizados como si fueran nuevos.
