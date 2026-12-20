import { obtenerConItems, listarPorEstado } from '../../services/pedidos.service';
import { obtener as obtenerProducto } from '../../services/catalogo.service';
import {
  EstadoPedido as EstadoPedidoGraphql,
  TipoProducto as TipoProductoGraphql,
  type PedidoResolvers,
  type ItemPedidoResolvers,
  type MesaResolvers,
  type Pedido as PedidoGraphql,
  type ItemPedido as ItemPedidoGraphql,
  type Variedad as VariedadGraphql,
} from '../generated/resolvers-types';

import type {
  PedidoItem as PedidoItemDb,
  TipoProducto as TipoProductoDb,
} from '../../tipos';

import type { ContextoGraphql } from '../contexto';

type ItemPedidoOrigen = PedidoItemDb & {
  producto?: ItemPedidoGraphql['producto'];
  subtotal?: number;
};

export type MesaOrigen = {
  id: string;
  numero: number;
  pedidos?: PedidoGraphql[];
};

const TIPO_PRODUCTO_MAP: Record<TipoProductoDb, TipoProductoGraphql> = {
  espresso: TipoProductoGraphql.Expreso,
  filtrado: TipoProductoGraphql.Filtrado,
  pasteleria: TipoProductoGraphql.Pasteleria,
};

export const pedidoResolvers = {
  Pedido: {
    mesa: (pedido) => {
      if (!pedido.mesa) return null;

      const numero = Number(pedido.mesa);
      return {
        id: String(numero),
        numero,
        pedidos: [],
      };
    },
    estado: (pedido) => {
      const estados: Record<string, EstadoPedidoGraphql> = {
        abierto: EstadoPedidoGraphql.Pendiente,
        preparando: EstadoPedidoGraphql.EnPreparacion,
        listo: EstadoPedidoGraphql.Listo,
        entregado: EstadoPedidoGraphql.Entregado,
        cancelado: EstadoPedidoGraphql.Cancelado,
      };

      return estados[pedido.estado] ?? EstadoPedidoGraphql.Pendiente;
    },
    items: async (pedido) => {
      const completo = await obtenerConItems(pedido.id);
      return (completo?.items ?? []) as unknown as ItemPedidoOrigen[];
    },
  } satisfies PedidoResolvers<ContextoGraphql>,

  ItemPedido: {
    producto: async (item) => {
      const producto = await obtenerProducto(item.producto_id);
      if (!producto) throw new Error('Producto del pedido inexistente');

      return {
        ...producto,
        id: String(producto.id),
       tipo: TIPO_PRODUCTO_MAP[producto.tipo],
        variedad: producto.variedad
  ? {
      nombre: producto.variedad,
      descripcion: '',
    }
  : null,
      };
    },
    subtotal: (item) =>
      Math.round(Number(item.precio_unitario) * item.cantidad),
  } satisfies ItemPedidoResolvers<ContextoGraphql, ItemPedidoOrigen>,

  Mesa: {
    pedidos: (mesa, args) =>
      listarPorEstado(
        String(mesa.numero),
        args.estado
          ? ({
              [EstadoPedidoGraphql.Pendiente]: 'abierto',
              [EstadoPedidoGraphql.EnPreparacion]: 'preparando',
              [EstadoPedidoGraphql.Listo]: 'listo',
              [EstadoPedidoGraphql.Entregado]: 'entregado',
              [EstadoPedidoGraphql.Cancelado]: 'cancelado',
            }[args.estado] ?? undefined)
          : undefined,
        args.limit,
      ),
  } satisfies MesaResolvers<ContextoGraphql, MesaOrigen>,
};