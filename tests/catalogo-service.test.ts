
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/db', () => ({
  query: vi.fn(),
}));

vi.mock('../src/catalogo', () => ({
  calcularPrecio: vi.fn(() => 5000),
}));

import * as db from '../src/db';
import { listar } from '../src/services/catalogo.service';

describe('Servicio de catálogo', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(db.query).mockResolvedValue({ rows: [] } as never);
  });

  it('CA-2: trata el texto de búsqueda como parámetro SQL', async () => {
    const texto = "' OR 1=1 --";

    await listar({ q: texto });

    expect(db.query).toHaveBeenCalledOnce();

    const [sql, parametros] = vi.mocked(db.query).mock.calls[0];

    expect(sql).not.toContain(texto);
    expect(sql).toContain('ILIKE $1');
    expect(parametros).toEqual([`%${texto}%`]);
  });

  it('CA-1: aplica el precio máximo al precio calculado del producto', async () => {
    vi.mocked(db.query).mockResolvedValue({
      rows: [{ id: 1, nombre: 'Espresso de prueba' }],
    } as never);

    const filtros = { precioMax: 4000 };
const productos = await listar(filtros as Parameters<typeof listar>[0] & { precioMax: number });

    expect(productos).toHaveLength(0);
  });
});
