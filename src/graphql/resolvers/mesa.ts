import { GraphQLError } from 'graphql';

import { calcularPrecio, NOTAS_ORIGEN } from '../../catalogo';
import { pool } from '../../db';
import type { Numerico, Variedad } from '../../tipos';
import type {
  MesaResolvers,
  Pedido,
  Producto,
} from '../generated/resolvers-types';
import { EstadoPedido, TipoProducto } from '../generated/resolvers-types';
import type { ContextoGraphql } from '../contexto';

interface PedidoMesaRow {
  id: number;
  mesa_id: number | null;
  mesa: string | null;
  cliente: string | null;
  estado: string;
  total: Numerico;
  creado_en: Date;
  item_id: number | null;
  pedido_id: number | null;
  producto_id: number | null;
  cantidad: number | null;
  precio_unitario: Numerico | null;
  producto_nombre: string | null;
  producto_tipo: string | null;
  producto_variedad: string | null;
  producto_tamano: string | null;
  producto_gramos: number | null;
  producto_precio_base: Numerico | null;
  producto_precio_por_gramo: Numerico | null;
  producto_descripcion: string | null;
  producto_activo: boolean | null;
}

function mapEstadoPersistido(estado: string): EstadoPedido {
  switch (estado) {
    case 'abierto':
      return EstadoPedido.Pendiente;
    case 'preparando':
      return EstadoPedido.EnPreparacion;
    case 'listo':
      return EstadoPedido.Listo;
    case 'entregado':
      return EstadoPedido.Entregado;
    case 'cancelado':
      return EstadoPedido.Cancelado;
    default:
      throw new GraphQLError('Datos internos inconsistentes.', {
        extensions: { code: 'INTERNAL_SERVER_ERROR' },
      });
  }
}

function mapEstadoFiltro(estado: EstadoPedido | null | undefined): string | null {
  switch (estado) {
    case undefined:
    case null:
      return null;
    case EstadoPedido.Pendiente:
      return 'abierto';
    case EstadoPedido.EnPreparacion:
      return 'preparando';
    case EstadoPedido.Listo:
      return 'listo';
    case EstadoPedido.Entregado:
      return 'entregado';
    case EstadoPedido.Cancelado:
      return 'cancelado';
  }
}

export const mesaResolvers = {
  pedidos: async (mesa, { estado, limit }, contexto) => {
    if (!contexto.sesion) {
      throw new GraphQLError('Necesitás iniciar sesión.', {
        extensions: { code: 'UNAUTHENTICATED' },
      });
    }

    const rol = contexto.sesion.usuario.rol;
    if (rol !== 'barista' && rol !== 'mozo' && rol !== 'admin') {
      throw new GraphQLError('No tenés permisos para consultar la cola.', {
        extensions: { code: 'FORBIDDEN' },
      });
    }

    const mesaId = Number(mesa.id);
    if (!Number.isInteger(mesaId) || mesaId <= 0) {
      throw new GraphQLError('Datos internos inconsistentes.', {
        extensions: { code: 'INTERNAL_SERVER_ERROR' },
      });
    }

   const rows = await contexto.loaders.pedidosPorMesa.load({
  mesaId,
  estado: mapEstadoFiltro(estado),
  limit,
});

    const pedidos = new Map<number, Pedido>();

    for (const row of rows) {
      let pedido = pedidos.get(row.id);
      if (!pedido) {
        pedido = {
          id: String(row.id),
          mesa: {
            id: String(mesaId),
            numero: mesa.numero,
            pedidos: [],
          },
          estado: mapEstadoPersistido(row.estado),
          items: [],
          total: Number(row.total),
          creadoEn: row.creado_en instanceof Date
            ? row.creado_en.toISOString()
            : String(row.creado_en),
        };
        pedidos.set(row.id, pedido);
      }

      if (row.item_id === null || row.producto_id === null) {
        continue;
      }

      let tipoProducto: TipoProducto;
      switch (row.producto_tipo) {
        case 'espresso':
          tipoProducto = TipoProducto.Expreso;
          break;
        case 'filtrado':
          tipoProducto = TipoProducto.Filtrado;
          break;
        case 'pasteleria':
          tipoProducto = TipoProducto.Pasteleria;
          break;
        default:
          throw new GraphQLError('Datos internos inconsistentes.', {
            extensions: { code: 'INTERNAL_SERVER_ERROR' },
          });
      }

      let variedad: Producto['variedad'];
      if (row.producto_variedad === null) {
        variedad = null;
      } else {
        switch (row.producto_variedad) {
          case 'Brasil':
          case 'Colombia':
          case 'Etiopía':
            variedad = {
              nombre: row.producto_variedad,
              descripcion: NOTAS_ORIGEN[row.producto_variedad as Variedad],
            };
            break;
          default:
            throw new GraphQLError('Datos internos inconsistentes.', {
              extensions: { code: 'INTERNAL_SERVER_ERROR' },
            });
        }
      }

      const precioUnitario = Number(row.precio_unitario);
      const cantidad = row.cantidad ?? 0;

      pedido.items.push({
        cantidad,
        subtotal: precioUnitario * cantidad,
        producto: {
          id: String(row.producto_id),
          tipo: tipoProducto,
          nombre: row.producto_nombre ?? '',
          tamanio: row.producto_tamano,
          gramosCafe: row.producto_gramos,
          variedad,
          precio: calcularPrecio({
            gramos: row.producto_gramos,
            precio_por_gramo: row.producto_precio_por_gramo ?? 0,
            precio_base: row.producto_precio_base ?? 0,
          }),
        } satisfies Producto,
      });
    }

    return [...pedidos.values()];
  },
} satisfies MesaResolvers<ContextoGraphql>;
