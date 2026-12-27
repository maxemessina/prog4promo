import { GraphQLError } from 'graphql';

import { NOTAS_ORIGEN } from '../../catalogo';
import {
  calcularImportesItem,
  type EstadoPedidoPersistido,
  type PedidoConRelacionesRow,
} from '../../services/pedidos.service';
import type { Pedido, Producto } from '../generated/resolvers-types';
import { EstadoPedido, TipoProducto } from '../generated/resolvers-types';

type FilaPedido = Omit<PedidoConRelacionesRow, 'mesa_numero'> & {
  mesa_numero?: number | null;
};

function datosInconsistentes(): GraphQLError {
  return new GraphQLError('Datos internos inconsistentes.', {
    extensions: { code: 'INTERNAL_SERVER_ERROR' },
  });
}

export function mapearEstadoPersistido(estado: string): EstadoPedido {
  switch (estado) {
    case 'abierto': return EstadoPedido.Pendiente;
    case 'preparando': return EstadoPedido.EnPreparacion;
    case 'listo': return EstadoPedido.Listo;
    case 'entregado': return EstadoPedido.Entregado;
    case 'cancelado': return EstadoPedido.Cancelado;
    default: throw datosInconsistentes();
  }
}

export function mapearEstadoAPersistencia(estado: EstadoPedido): EstadoPedidoPersistido {
  switch (estado) {
    case EstadoPedido.Pendiente: return 'abierto';
    case EstadoPedido.EnPreparacion: return 'preparando';
    case EstadoPedido.Listo: return 'listo';
    case EstadoPedido.Entregado: return 'entregado';
    case EstadoPedido.Cancelado: return 'cancelado';
  }
}

export function mapearEstadoFiltro(
  estado: EstadoPedido | null | undefined,
): EstadoPedidoPersistido | null {
  return estado == null ? null : mapearEstadoAPersistencia(estado);
}

export function mapearTipoProducto(tipo: string | null): TipoProducto {
  switch (tipo) {
    case 'espresso': return TipoProducto.Expreso;
    case 'filtrado': return TipoProducto.Filtrado;
    case 'pasteleria': return TipoProducto.Pasteleria;
    default: throw datosInconsistentes();
  }
}

export function mapearVariedad(variedad: string | null): Producto['variedad'] {
  switch (variedad) {
    case null: return null;
    case 'Brasil':
    case 'Colombia':
    case 'Etiopía':
      return { nombre: variedad, descripcion: NOTAS_ORIGEN[variedad] };
    default: throw datosInconsistentes();
  }
}

export function mapearPedidos(
  rows: readonly FilaPedido[],
  mesaPadre?: { id: string; numero: number },
): Pedido[] {
  const pedidos = new Map<number, Pedido>();
  for (const row of rows) {
    let pedido = pedidos.get(row.id);
    if (!pedido) {
      const mesa = mesaPadre
        ? { ...mesaPadre, pedidos: [] }
        : row.mesa_id !== null && row.mesa_numero != null
          ? { id: String(row.mesa_id), numero: row.mesa_numero, pedidos: [] }
          : null;
      pedido = {
        id: String(row.id),
        mesa,
        estado: mapearEstadoPersistido(row.estado),
        items: [],
        total: Number(row.total),
        creadoEn: row.creado_en instanceof Date ? row.creado_en.toISOString() : String(row.creado_en),
      };
      pedidos.set(row.id, pedido);
    }

    if (row.item_id === null || row.producto_id === null) continue;
    const cantidad = row.cantidad ?? 0;
    const importes = calcularImportesItem(cantidad, row.precio_unitario, {
      gramos: row.producto_gramos,
      precio_por_gramo: row.producto_precio_por_gramo ?? 0,
      precio_base: row.producto_precio_base ?? 0,
    });
    pedido.items.push({
      cantidad,
      subtotal: importes.subtotal,
      producto: {
        id: String(row.producto_id),
        tipo: mapearTipoProducto(row.producto_tipo),
        nombre: row.producto_nombre ?? '',
        tamanio: row.producto_tamano,
        gramosCafe: row.producto_gramos,
        variedad: mapearVariedad(row.producto_variedad),
        precio: importes.precioProducto,
      },
    });
  }
  return [...pedidos.values()];
}
