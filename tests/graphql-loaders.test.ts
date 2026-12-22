
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/db', () => ({
  pool: {
    query: vi.fn(),
  },
}));

import { pool } from '../src/db';
import { crearLoaders } from '../src/graphql/loaders';

describe('DataLoader de pedidos por mesa', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('agrupa seis cargas en una sola consulta SQL y conserva el orden', async () => {
    const filas = Array.from({ length: 6 }, (_, indice) => ({
      solicitud_id: indice + 1,
      id: 100 + indice,
    }));

    vi.mocked(pool.query).mockResolvedValue({
      rows: filas,
    } as never);

    const loaders = crearLoaders();

    const resultados = await Promise.all(
      Array.from({ length: 6 }, (_, indice) =>
        loaders.pedidosPorMesa.load({
          mesaId: indice + 1,
          estado: null,
          limit: 20,
        }),
      ),
    );

    expect(pool.query).toHaveBeenCalledTimes(1);

    expect(resultados.map((grupo) => grupo[0]?.id)).toEqual([
      100, 101, 102, 103, 104, 105,
    ]);

    const parametros = vi.mocked(pool.query).mock.calls[0][1];

    expect(parametros).toEqual([
      [1, 2, 3, 4, 5, 6],
      [null, null, null, null, null, null],
      [20, 20, 20, 20, 20, 20],
    ]);
  });
});
