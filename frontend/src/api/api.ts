import { productosGraphqlRespuestaSchema } from '../schemas/productoSchema';

const CONSULTA_PRODUCTOS = `
  query Productos {
    productos {
      id
      tipo
      nombre
      tamanio
      gramosCafe
      variedad {
        nombre
        descripcion
      }
      precio
    }
  }
`;

type ClienteGraphQL = {
  consultar: (
    operacion: string,
    variables?: Record<string, unknown>
  ) => Promise<unknown>;
};

export async function obtenerProductos() {
  const cliente = (globalThis as typeof globalThis & {
    window: ClienteGraphQL;
  }).window;

  const respuesta = await cliente.consultar(CONSULTA_PRODUCTOS, {});

  return productosGraphqlRespuestaSchema.parse(respuesta);
}