import DataLoader from 'dataloader';

import {
  listarFilasPorMesas,
  type PedidoMesaRow,
  type PedidosMesaKey,
} from '../services/pedidos.service';

export function crearLoaders() {
  const pedidosPorMesa = new DataLoader<PedidosMesaKey, PedidoMesaRow[], string>(
    async (keys) => {
      const rows = await listarFilasPorMesas(keys);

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