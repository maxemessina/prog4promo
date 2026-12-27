import { randomBytes } from 'node:crypto';
import type { PoolClient, QueryResult, QueryResultRow } from 'pg';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { conectarPool } = vi.hoisted(() => ({
  conectarPool: vi.fn<() => Promise<PoolClient>>(),
}));

vi.mock('../src/db', async (importOriginal) => ({
  ...await importOriginal<typeof import('../src/db')>(),
  pool: {
    connect: conectarPool,
    query: vi.fn(),
    end: vi.fn(),
  },
}));

import app from '../src/app';
import { sesiones } from '../src/middleware/sesion';
import type { Producto } from '../src/tipos';

interface ConsultaRegistrada {
  sql: string;
  parametros: unknown[];
}

const mutationCrearPedido = `
  mutation CrearPedido($input: NuevoPedidoInput!) {
    crearPedido(input: $input) {
      id
      estado
      total
      items {
        cantidad
        subtotal
        producto {
          id
          precio
        }
      }
    }
  }
`;

function crearSesionCliente() {
  const id = randomBytes(32).toString('hex');
  const token = randomBytes(32).toString('hex');
  const ahora = Date.now();
  sesiones.set(id, {
    usuario: { id: 7, username: 'cliente-rangos', rol: 'cliente', nombre: null },
    creadaEn: ahora,
    expiraEn: ahora + 60_000,
    csrfToken: token,
  });
  return { id, token };
}

function crearProductoFixture(overrides: Partial<Producto>): Producto {
  return {
    id: 1,
    nombre: 'Cafe de prueba',
    tipo: 'espresso',
    variedad: 'Colombia',
    tamano: 'Mediano',
    gramos: 0,
    precio_base: '100.00',
    precio_por_gramo: '0.00',
    descripcion: 'Fixture',
    activo: true,
    ...overrides,
  };
}

function crearConexionSimulada(productos: Producto[]) {
  const consultas: ConsultaRegistrada[] = [];
  const itemsInsertados: Array<{
    id: number;
    pedido_id: number;
    producto_id: number;
    cantidad: number;
    precio_unitario: string | number;
  }> = [];
  let totalInsertado: string | number = 0;

  const query = vi.fn(
    async <T extends QueryResultRow = QueryResultRow>(
      sql: string,
      parametros: unknown[] = [],
    ): Promise<QueryResult<T>> => {
      consultas.push({ sql, parametros });
      const normalizada = sql.replace(/\s+/g, ' ').trim();

      if (
        normalizada === 'BEGIN' ||
        normalizada === 'COMMIT' ||
        normalizada === 'ROLLBACK'
      ) {
        return { rows: [], rowCount: 0, command: normalizada, oid: 0, fields: [] };
      }

      if (normalizada.includes('FROM productos WHERE')) {
        const ids = Array.isArray(parametros[0]) ? parametros[0] : [];
        const encontrados = productos.filter((p) => ids.includes(p.id) && p.activo);
        return {
          rows: encontrados as unknown as T[],
          rowCount: encontrados.length,
          command: 'SELECT',
          oid: 0,
          fields: [],
        };
      }

      if (normalizada.startsWith('INSERT INTO pedidos')) {
        totalInsertado = parametros[3] as string | number;
        return {
          rows: [{
            id: 500,
            mesa: parametros[1],
            cliente: parametros[2],
            estado: 'abierto',
            total: totalInsertado,
            creado_en: new Date('2026-12-26T21:00:00Z'),
          }] as unknown as T[],
          rowCount: 1,
          command: 'INSERT',
          oid: 0,
          fields: [],
        };
      }

      if (normalizada.startsWith('INSERT INTO pedido_items')) {
        itemsInsertados.push({
          id: itemsInsertados.length + 1,
          pedido_id: Number(parametros[0]),
          producto_id: Number(parametros[1]),
          cantidad: Number(parametros[2]),
          precio_unitario: parametros[3] as string | number,
        });
        return { rows: [], rowCount: 1, command: 'INSERT', oid: 0, fields: [] };
      }

      if (normalizada.includes('FROM pedido_items pi')) {
        const filas = itemsInsertados.map((item) => {
          const producto = productos.find((p) => p.id === item.producto_id);
          if (!producto) throw new Error('Producto ausente en fixture');
          return {
            id: item.id,
            pedido_id: item.pedido_id,
            producto_id: item.producto_id,
            cantidad: item.cantidad,
            precio_unitario: String(item.precio_unitario),
            producto_id_completo: producto.id,
            producto_nombre: producto.nombre,
            producto_tipo: producto.tipo,
            producto_variedad: producto.variedad,
            producto_tamano: producto.tamano,
            producto_gramos: producto.gramos,
            producto_precio_base: String(producto.precio_base),
            producto_precio_por_gramo: String(producto.precio_por_gramo),
            producto_descripcion: producto.descripcion,
            producto_activo: producto.activo,
          };
        });
        return {
          rows: filas as unknown as T[],
          rowCount: filas.length,
          command: 'SELECT',
          oid: 0,
          fields: [],
        };
      }

      throw new Error(`Consulta no contemplada en la simulacion: ${normalizada}`);
    },
  );

  const release = vi.fn();
  const cliente = { query, release } as unknown as PoolClient;
  conectarPool.mockResolvedValueOnce(cliente);

  return { consultas, itemsInsertados, release };
}

describe('04-crear-pedido CA-7 a CA-11 y 35-panel-restante CA-2c: rangos y consistencia de pedidos', () => {
  beforeEach(() => {
    sesiones.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    sesiones.clear();
  });

  it('CA-7: permite crear un pedido en el limite superior valido 2147483647 con cantidad 1', async () => {
    const actual = crearSesionCliente();
    const { consultas, itemsInsertados } = crearConexionSimulada([
      crearProductoFixture({
        id: 1,
        gramos: 22,
        precio_base: '1.00',
        precio_por_gramo: '97612893.00',
      }),
    ]);

    const respuesta = await request(app)
      .post('/graphql')
      .set('Cookie', `sid=${actual.id}`)
      .set('X-CSRF-Token', actual.token)
      .send({
        query: mutationCrearPedido,
        variables: { input: { items: [{ productoId: '1', cantidad: 1 }] } },
      });

    expect(respuesta.body.errors).toBeUndefined();
    expect(respuesta.body.data.crearPedido).toMatchObject({
      id: '500',
      estado: 'PENDIENTE',
      total: 2147483647,
      items: [{
        cantidad: 1,
        subtotal: 2147483647,
        producto: { id: '1', precio: 2147483647 },
      }],
    });
    expect(itemsInsertados).toEqual([
      expect.objectContaining({ producto_id: 1, cantidad: 1, precio_unitario: 2147483647 }),
    ]);
    expect(consultas.some((c) => c.sql.trim() === 'COMMIT')).toBe(true);
  });

  it('CA-8 y CA-2c: rechaza con BAD_USER_INPUT un subtotal fuera de rango antes del primer INSERT', async () => {
    const actual = crearSesionCliente();
    const { consultas } = crearConexionSimulada([
      crearProductoFixture({
        id: 1,
        gramos: 20,
        precio_base: '0.00',
        precio_por_gramo: '75000000.00',
      }),
    ]);

    const respuesta = await request(app)
      .post('/graphql')
      .set('Cookie', `sid=${actual.id}`)
      .set('X-CSRF-Token', actual.token)
      .send({
        query: mutationCrearPedido,
        variables: { input: { items: [{ productoId: '1', cantidad: 2 }] } },
      });

    expect(respuesta.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
    expect(respuesta.body.errors[0].path).toEqual(['crearPedido']);
    expect(consultas.some((c) => c.sql.includes('INSERT INTO'))).toBe(false);
    expect(consultas.some((c) => c.sql.trim() === 'ROLLBACK')).toBe(true);
  });

  it('CA-9 y CA-2c: rechaza con BAD_USER_INPUT un total fuera de rango incluidos items repetidos antes del primer INSERT', async () => {
    const actual = crearSesionCliente();
    const { consultas } = crearConexionSimulada([
      crearProductoFixture({
        id: 1,
        gramos: 20,
        precio_base: '0.00',
        precio_por_gramo: '75000000.00',
      }),
    ]);

    const respuesta = await request(app)
      .post('/graphql')
      .set('Cookie', `sid=${actual.id}`)
      .set('X-CSRF-Token', actual.token)
      .send({
        query: mutationCrearPedido,
        variables: {
          input: {
            items: [
              { productoId: '1', cantidad: 1 },
              { productoId: '1', cantidad: 1 },
            ],
          },
        },
      });

    expect(respuesta.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
    expect(respuesta.body.errors[0].path).toEqual(['crearPedido']);
    expect(consultas.some((c) => c.sql.includes('INSERT INTO'))).toBe(false);
    expect(consultas.some((c) => c.sql.trim() === 'ROLLBACK')).toBe(true);
  });

  it.each([
    ['precio fraccionario', { gramos: 0, precio_base: '10.25', precio_por_gramo: '0.00' }],
    ['precio negativo', { gramos: 0, precio_base: '-1.00', precio_por_gramo: '0.00' }],
    ['precio superior a 2147483647', { gramos: 22, precio_base: '2.00', precio_por_gramo: '97612893.00' }],
  ])('CA-10 y CA-5: rechaza producto con %s con BAD_USER_INPUT sin escribir', async (_caso, precios) => {
    const actual = crearSesionCliente();
    const { consultas } = crearConexionSimulada([
      crearProductoFixture({ id: 1, ...precios }),
    ]);

    const respuesta = await request(app)
      .post('/graphql')
      .set('Cookie', `sid=${actual.id}`)
      .set('X-CSRF-Token', actual.token)
      .send({
        query: mutationCrearPedido,
        variables: { input: { items: [{ productoId: '1', cantidad: 1 }] } },
      });

    expect(respuesta.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
    expect(respuesta.body.errors[0].path).toEqual(['crearPedido']);
    expect(consultas.some((c) => c.sql.includes('INSERT INTO'))).toBe(false);
    expect(consultas.some((c) => c.sql.trim() === 'ROLLBACK')).toBe(true);
  });

  it('CA-10: acepta producto con aritmetica decimal exacta sin redondeo', async () => {
    const actual = crearSesionCliente();
    const { itemsInsertados } = crearConexionSimulada([
      crearProductoFixture({
        id: 1,
        gramos: 3,
        precio_base: '0.03',
        precio_por_gramo: '0.99',
      }),
    ]);

    const respuesta = await request(app)
      .post('/graphql')
      .set('Cookie', `sid=${actual.id}`)
      .set('X-CSRF-Token', actual.token)
      .send({
        query: mutationCrearPedido,
        variables: { input: { items: [{ productoId: '1', cantidad: 2 }] } },
      });

    expect(respuesta.body.errors).toBeUndefined();
    expect(respuesta.body.data.crearPedido).toMatchObject({
      total: 6,
      items: [{
        cantidad: 2,
        subtotal: 6,
        producto: { id: '1', precio: 3 },
      }],
    });
    expect(itemsInsertados[0]).toMatchObject({ precio_unitario: 3 });
  });

  it('CA-11: protege las filas de productos dentro de la transaccion para evitar cambios concurrentes de precio', async () => {
    const actual = crearSesionCliente();
    const { consultas } = crearConexionSimulada([
      crearProductoFixture({
        id: 1,
        gramos: 10,
        precio_base: '1000.00',
        precio_por_gramo: '100.00',
      }),
    ]);

    const respuesta = await request(app)
      .post('/graphql')
      .set('Cookie', `sid=${actual.id}`)
      .set('X-CSRF-Token', actual.token)
      .send({
        query: mutationCrearPedido,
        variables: { input: { items: [{ productoId: '1', cantidad: 1 }] } },
      });

    expect(respuesta.body.errors).toBeUndefined();
    const seleccionProductos = consultas.find((c) => c.sql.includes('FROM productos WHERE'));
    expect(seleccionProductos).toBeDefined();
    expect(seleccionProductos?.sql).toMatch(/\bFOR\s+(KEY\s+)?(SHARE|UPDATE)\b/i);
  });
});
