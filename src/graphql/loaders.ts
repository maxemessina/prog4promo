import DataLoader from 'dataloader';

import { pool } from '../db';
import type { Numerico } from '../tipos';

export interface PedidoMesaRow {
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

export interface PedidosMesaKey {
  mesaId: number;
  estado: string | null;
  limit: number;
}

export function crearLoaders() {
  const pedidosPorMesa = new DataLoader<PedidosMesaKey, PedidoMesaRow[], string>(
    async (keys) => {
      const { rows } = await pool.query<
        PedidoMesaRow & { solicitud_id: number }
      >(
        `WITH solicitudes AS (
           SELECT
             mesa_id,
             estado,
             limite,
             ordinalidad
           FROM unnest(
             $1::integer[],
             $2::text[],
             $3::integer[]
           ) WITH ORDINALITY AS s(
             mesa_id,
             estado,
             limite,
             ordinalidad
           )
         ),
         pedidos_seleccionados AS (
           SELECT
             s.ordinalidad,
             p.*
           FROM solicitudes s
           JOIN LATERAL (
             SELECT p.*
             FROM pedidos p
             WHERE p.mesa_id = s.mesa_id
               AND (s.estado IS NULL OR p.estado = s.estado)
             ORDER BY p.id DESC
             LIMIT s.limite
           ) p ON true
         )
         SELECT
           ps.ordinalidad AS solicitud_id,
           ps.id,
           ps.mesa_id,
           ps.mesa,
           ps.cliente,
           ps.estado,
           ps.total,
           ps.creado_en,
           pi.id AS item_id,
           pi.pedido_id,
           pi.producto_id,
           pi.cantidad,
           pi.precio_unitario,
           pr.nombre AS producto_nombre,
           pr.tipo AS producto_tipo,
           pr.variedad AS producto_variedad,
           pr.tamano AS producto_tamano,
           pr.gramos AS producto_gramos,
           pr.precio_base AS producto_precio_base,
           pr.precio_por_gramo AS producto_precio_por_gramo,
           pr.descripcion AS producto_descripcion,
           pr.activo AS producto_activo
         FROM pedidos_seleccionados ps
         LEFT JOIN pedido_items pi ON pi.pedido_id = ps.id
         LEFT JOIN productos pr ON pr.id = pi.producto_id
         ORDER BY ps.ordinalidad, ps.id DESC, pi.id`,
        [
          keys.map((key) => key.mesaId),
          keys.map((key) => key.estado),
          keys.map((key) => key.limit),
        ],
      );

      const resultados = keys.map(() => [] as PedidoMesaRow[]);

      for (const row of rows) {
        resultados[row.solicitud_id - 1].push(row);
      }

      return resultados;
    },
    {
      cacheKeyFn: (key) =>
        `${key.mesaId}:${key.estado ?? ''}:${key.limit}`,
    },
  );

  return { pedidosPorMesa };
}

export type GraphqlLoaders = ReturnType<typeof crearLoaders>;