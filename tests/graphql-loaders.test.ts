
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { ejecutarConsulta } = vi.hoisted(() => ({
  ejecutarConsulta: vi.fn<(sql: string, parametros: unknown[]) => Promise<{ rows: { solicitud_id: number; id: number }[] }>>(),
}));

vi.mock('../src/db', () => ({
  pool: {
    query: ejecutarConsulta,
  },
}));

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

    ejecutarConsulta.mockResolvedValue({
      rows: filas,
    });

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

    expect(ejecutarConsulta).toHaveBeenCalledTimes(1);

    expect(resultados.map((grupo) => grupo[0]?.id)).toEqual([
      100, 101, 102, 103, 104, 105,
    ]);

    const parametros = ejecutarConsulta.mock.calls[0][1];

    expect(parametros).toEqual([
      [1, 2, 3, 4, 5, 6],
      [null, null, null, null, null, null],
      [20, 20, 20, 20, 20, 20],
    ]);
  });

  it('CA-2: conserva el orden con claves repetidas y devuelve una lista vacía para las ausentes', async () => {
    ejecutarConsulta.mockResolvedValue({
      rows: [
        { solicitud_id: 2, id: 50 },
        { solicitud_id: 1, id: 30 },
      ],
    });

    const loader = crearLoaders().pedidosPorMesa;
    const claves = [3, 5, 3, 9].map((mesaId) => ({
      mesaId,
      estado: null,
      limit: 20,
    }));
    const resultados = await Promise.all(claves.map((clave) => loader.load(clave)));

    expect(resultados.map((grupo) => grupo.map((pedido) => pedido.id))).toEqual([
      [30], [50], [30], [],
    ]);
    expect(ejecutarConsulta).toHaveBeenCalledTimes(1);
    expect(ejecutarConsulta.mock.calls[0][1]).toEqual([
      [3, 5, 9], [null, null, null], [20, 20, 20],
    ]);
  });

  it('CA-3: dos instancias no comparten la caché de una misma clave', async () => {
    ejecutarConsulta.mockResolvedValue({ rows: [{ solicitud_id: 1, id: 30 }] });
    const clave = { mesaId: 3, estado: null, limit: 20 };

    await crearLoaders().pedidosPorMesa.load(clave);
    await crearLoaders().pedidosPorMesa.load(clave);

    expect(ejecutarConsulta).toHaveBeenCalledTimes(2);
  });
});
