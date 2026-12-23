
import { productosGraphqlRespuestaSchema } from '../schemas/productoSchema';
import {
    crearPedidoGraphqlRespuestaSchema,
    obtenerPedidoGraphqlRespuestaSchema,
    nuevoPedidoVariablesSchema,
    consultaPedidoVariablesSchema,
} from '../schemas/pedidoSchema';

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

const CREAR_PEDIDO = `
  mutation CrearPedido($input: NuevoPedidoInput!) {
    crearPedido(input: $input) {
      id
      estado
      total
      creadoEn
      items {
        producto {
          id
          nombre
          precio
        }
        cantidad
        subtotal
      }
    }
  }
`;

const CONSULTA_PEDIDO = `
  query Pedido($id: ID!) {
    pedido(id: $id) {
      id
      estado
      total
      creadoEn
      items {
        producto {
          id
          nombre
          precio
        }
        cantidad
        subtotal
      }
    }
  }
`;

type ClienteGraphQL = {
    consultar: (
        operacion: string,
        variables?: Record<string, unknown>
    ) => Promise<unknown>;
};

type ItemNuevoPedido = {
    productoId: number | string;
    cantidad: number;
};

export async function obtenerProductos() {
    const cliente = (globalThis as typeof globalThis & {
        window: ClienteGraphQL;
    }).window;

    const respuesta = await cliente.consultar(CONSULTA_PRODUCTOS, {});

    return productosGraphqlRespuestaSchema.parse(respuesta);
}

export async function crearPedido(
    mesaId: number,
    items: ItemNuevoPedido[]
) {
    const cliente = (globalThis as typeof globalThis & {
        window: ClienteGraphQL;
    }).window;

    const variables = nuevoPedidoVariablesSchema.parse({
        input: {
            mesaId,
            items: items.map((item) => ({
                productoId: String(item.productoId),
                cantidad: item.cantidad,
            })),
        },
    });

    const respuesta = await cliente.consultar(CREAR_PEDIDO, variables);

    return crearPedidoGraphqlRespuestaSchema.parse(respuesta);
}

export async function obtenerPedido(id: string) {
    const cliente = (globalThis as typeof globalThis & {
        window: ClienteGraphQL;
    }).window;

    const variables = consultaPedidoVariablesSchema.parse({ id });

    const respuesta = await cliente.consultar(CONSULTA_PEDIDO, variables);

    return obtenerPedidoGraphqlRespuestaSchema.parse(respuesta);
}
