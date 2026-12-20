
import { buildSchema } from 'graphql';

export const schema = buildSchema(`
  type Producto {
    id: ID!
    nombre: String!
    tipo: String!
    variedad: String
    tamano: String
    gramos: Float
    precio_base: Float!
    precio_por_gramo: Float!
    descripcion: String!
    activo: Boolean!
    precio: Float!
  }

  type Query {
    productos(
      tipo: String
      variedad: String
      q: String
    ): [Producto!]!

    producto(id: ID!): Producto

    variedades: [String!]!
  }
`);
