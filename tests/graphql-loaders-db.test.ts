import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import app from '../src/app';
import { pool, query } from '../src/db';
import { crearLoaders } from '../src/graphql/loaders';
import { sesiones } from '../src/middleware/sesion';
import type { Rol } from '../src/tipos';

const habilitada = process.env.TFGCO17_DB_INTEGRATION === 'true';
const clientePrueba = `tfgco17-${randomBytes(12).toString('hex')}`;
const sesionesPrueba: string[] = [];
const mesasPrueba: number[] = [];
const pedidosPrueba: number[] = [];
let productoId: number | undefined;
let destinoVerificado = false;

function cookie(rol: Rol, usuarioId: number): string {
  const id = randomBytes(32).toString('hex');
  const ahora = Date.now();
  sesionesPrueba.push(id);
  sesiones.set(id, {
    usuario: { id: usuarioId, username: `tfgco17-usuario-${usuarioId}`, nombre: null, rol },
    creadaEn: ahora,
    expiraEn: ahora + 60_000,
    csrfToken: randomBytes(32).toString('hex'),
  });
  return `sid=${id}`;
}

describe.skipIf(!habilitada)('TFGCO-17: relaciones GraphQL con PostgreSQL aislado', () => {
  beforeAll(async () => {
    if (
      process.env.NODE_ENV !== 'test' ||
      process.env.DB_NAME !== 'origen_tfgco17_test' ||
      !['127.0.0.1', 'localhost'].includes(process.env.DB_HOST ?? '')
    ) {
      throw new Error('Estas pruebas requieren PostgreSQL local aislado y DB_NAME=origen_tfgco17_test');
    }

    const destino = await query<{ nombre: string }>('SELECT current_database() AS nombre');
    if (destino.rows[0]?.nombre !== 'origen_tfgco17_test') {
      throw new Error('La base conectada no coincide con la base aislada de TFGCO-17');
    }
    destinoVerificado = true;

    const producto = await query<{ id: number }>(
      `INSERT INTO productos (nombre, tipo, variedad, tamano, gramos, precio_base, precio_por_gramo)
       VALUES ($1, 'espresso', 'Colombia', 'Mediano', 20, 1000, 0) RETURNING id`,
      [clientePrueba],
    );
    productoId = producto.rows[0].id;

    const mesas = await query<{ id: number; numero: number }>(
      `INSERT INTO mesas (numero)
       SELECT base.minimo - serie.numero
       FROM (SELECT LEAST(COALESCE(MIN(numero), 0), 0) AS minimo FROM mesas) base
       CROSS JOIN generate_series(1, 20) AS serie(numero)
       RETURNING id, numero`,
    );
    mesasPrueba.push(...mesas.rows.sort((a, b) => b.numero - a.numero).map((mesa) => mesa.id));

    const pedidos = await query<{ id: number; mesa_id: number }>(
      `INSERT INTO pedidos (mesa_id, cliente, estado, total)
       SELECT mesa_id, $2, 'abierto', 1000 FROM unnest($1::integer[]) AS mesa_id
       RETURNING id, mesa_id`,
      [mesasPrueba, clientePrueba],
    );
    const pedidosPorMesa = new Map(pedidos.rows.map((pedido) => [pedido.mesa_id, pedido.id]));
    for (const mesaId of mesasPrueba) {
      const pedidoId = pedidosPorMesa.get(mesaId);
      if (pedidoId === undefined) throw new Error(`No se creó el pedido de la mesa ${mesaId}`);
      pedidosPrueba.push(pedidoId);
    }
    await query(
      `INSERT INTO pedido_items (pedido_id, producto_id, cantidad, precio_unitario)
       SELECT pedido_id, $2, 1, 1000 FROM unnest($1::integer[]) AS pedido_id`,
      [pedidosPrueba, productoId],
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    for (const id of sesionesPrueba.splice(0)) sesiones.delete(id);
  });

  afterAll(async () => {
    try {
      if (destinoVerificado) {
        await query('DELETE FROM pedidos WHERE cliente = $1 AND id = ANY($2::integer[])', [
          clientePrueba, pedidosPrueba,
        ]);
        if (productoId !== undefined) {
          await query('DELETE FROM productos WHERE id = $1 AND nombre = $2', [productoId, clientePrueba]);
        }
        await query('DELETE FROM mesas WHERE id = ANY($1::integer[])', [mesasPrueba]);
      }
    } finally {
      await pool.end();
    }
  });

  it('CA-1: la misma consulta de 1 y 20 pedidos con relaciones usa como máximo 4 SQL sin crecer', async () => {
    const consulta = `query Pedidos($limite: Int!) {
      pedidos(limit: $limite) {
        id
        mesa { id numero pedidos(limit: 1) { id items { cantidad producto { id nombre } } } }
        items { cantidad producto { id nombre } }
      }
    }`;
    const cuentaSql = vi.spyOn(pool, 'query');
    const conteos: number[] = [];

    for (const limite of [1, 20]) {
      cuentaSql.mockClear();
      const respuesta = await request(app).post('/graphql')
        .set('Cookie', cookie('admin', 1))
        .send({ query: consulta, variables: { limite } });

      expect(respuesta.body.errors).toBeUndefined();
      expect(respuesta.body.data.pedidos).toHaveLength(limite);
      for (const pedido of respuesta.body.data.pedidos) {
        expect(pedido.items).toEqual([
          expect.objectContaining({ cantidad: 1, producto: expect.objectContaining({ id: String(productoId) }) }),
        ]);
        expect(pedido.mesa.pedidos).toEqual([
          expect.objectContaining({
            id: pedido.id,
            items: [expect.objectContaining({ producto: expect.objectContaining({ id: String(productoId) }) })],
          }),
        ]);
      }
      conteos.push(cuentaSql.mock.calls.length);
    }

    expect(conteos[0]).toBeGreaterThan(0);
    expect(conteos[0]).toBeLessThanOrEqual(4);
    expect(conteos[1]).toBeLessThanOrEqual(4);
    expect(conteos[1]).toBe(conteos[0]);
  });

  it('CA-2: conserva correspondencia y orden para claves repetidas, filtros y mesa sin pedidos', async () => {
    const loader = crearLoaders().pedidosPorMesa;
    const clave = { mesaId: mesasPrueba[0], estado: null, limit: 20 };
    const resultados = await Promise.all([
      loader.load({ mesaId: mesasPrueba[1], estado: null, limit: 20 }),
      loader.load(clave),
      loader.load({ ...clave }),
      loader.load({ ...clave, estado: 'cancelado' }),
      loader.load({ mesaId: 2147483647, estado: null, limit: 20 }),
    ]);

    expect(resultados.map((pedidos) => pedidos.map((pedido) => pedido.id))).toEqual([
      [pedidosPrueba[1]], [pedidosPrueba[0]], [pedidosPrueba[0]], [], [],
    ]);
  });

  it('CA-3: dos usuarios autorizados no comparten caché y un cliente no accede a la relación', async () => {
    const consulta = `query Pedido($id: ID!) {
      pedido(id: $id) { mesa { pedidos(limit: 1) { id } } }
    }`;
    const cuentaSql = vi.spyOn(pool, 'query');
    const conteos: number[] = [];

    for (const [rol, id] of [['admin', 1], ['mozo', 2], ['cliente', 3]] as const) {
      cuentaSql.mockClear();
      const respuesta = await request(app).post('/graphql')
        .set('Cookie', cookie(rol, id))
        .send({ query: consulta, variables: { id: String(pedidosPrueba[0]) } });

      if (rol === 'cliente') {
        expect(respuesta.body.data.pedido.mesa).toBeNull();
        expect(respuesta.body.errors[0].extensions.code).toBe('FORBIDDEN');
      } else {
        expect(respuesta.body.errors).toBeUndefined();
        expect(respuesta.body.data.pedido.mesa.pedidos).toEqual([{ id: String(pedidosPrueba[0]) }]);
      }
      conteos.push(cuentaSql.mock.calls.length);
    }

    expect(conteos).toEqual([2, 2, 1]);
  });
});
