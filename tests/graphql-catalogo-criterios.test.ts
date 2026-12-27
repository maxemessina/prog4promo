import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ApolloServer } from '@apollo/server';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/db', () => ({
  query: vi.fn(),
  pool: { query: vi.fn() },
}));

import * as db from '../src/db';
import { queryResolvers } from '../src/graphql/resolvers/query';
import { formatearError } from '../src/graphql/seguridad';
import type { Producto } from '../src/tipos';

const expreso: Producto = {
  id: 1,
  nombre: 'Espresso Mediano Colombia',
  tipo: 'espresso',
  variedad: 'Colombia',
  tamano: 'Mediano',
  gramos: 27,
  precio_base: 2500,
  precio_por_gramo: 180,
  descripcion: 'Espresso de prueba',
  activo: true,
};

const server = new ApolloServer({
  typeDefs: readFileSync(
    path.join(process.cwd(), 'src/graphql/schema.graphql'),
    'utf8',
  ),
  resolvers: { Query: queryResolvers },
  formatError: formatearError,
});

function responderProductos(rows: Producto[]) {
  vi.mocked(db.query).mockResolvedValueOnce({
    rows,
    rowCount: rows.length,
    command: 'SELECT',
    oid: 0,
    fields: [],
  });
}

describe('TFGCO-18: criterios del catálogo GraphQL', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  afterAll(async () => {
    await server.stop();
  });

  it.each([
    {
      nombre: 'tipo',
      filtro: { tipo: 'EXPRESO' },
      condicion: 'tipo = $1',
      parametro: 'espresso',
    },
    {
      nombre: 'origen',
      filtro: { origen: 'Colombia' },
      condicion: 'variedad = $1',
      parametro: 'Colombia',
    },
    {
      nombre: 'texto',
      filtro: { texto: "café' y té" },
      condicion: 'nombre ILIKE $1',
      parametro: "%café' y té%",
    },
  ])('CA-1: parametriza el filtro individual por $nombre', async ({
    filtro,
    condicion,
    parametro,
  }) => {
    responderProductos([expreso]);

    const respuesta = await server.executeOperation({
      query: 'query Productos($filtro: FiltroProductos!) { productos(filtro: $filtro) { id } }',
      variables: { filtro },
    });

    expect(respuesta.body.kind).toBe('single');
    if (respuesta.body.kind !== 'single') throw new Error('Respuesta inesperada');
    expect(respuesta.body.singleResult.errors).toBeUndefined();
    expect(respuesta.body.singleResult.data).toEqual({ productos: [{ id: '1' }] });
    const [sql, parametros] = vi.mocked(db.query).mock.calls[0];
    expect(sql).toContain(condicion);
    expect(sql).not.toContain(parametro);
    expect(parametros).toEqual([parametro]);
  });

  it('CA-1: combina filtros parametrizados y aplica precio máximo antes del límite', async () => {
    responderProductos([
      { ...expreso, id: 2, gramos: 50 },
      expreso,
    ]);

    const respuesta = await server.executeOperation({
      query: `
        query Productos($filtro: FiltroProductos!, $limit: Int!) {
          productos(filtro: $filtro, limit: $limit) { id nombre precio }
        }
      `,
      variables: {
        filtro: {
          tipo: 'EXPRESO',
          origen: 'Colombia',
          texto: 'Espresso',
          precioMax: 7360,
        },
        limit: 1,
      },
    });

    expect(respuesta.body.kind).toBe('single');
    if (respuesta.body.kind !== 'single') throw new Error('Respuesta inesperada');
    expect(respuesta.body.singleResult.errors).toBeUndefined();
    expect(respuesta.body.singleResult.data).toEqual({
      productos: [{ id: '1', nombre: expreso.nombre, precio: 7360 }],
    });

    expect(db.query).toHaveBeenCalledOnce();
    const [sql, parametros] = vi.mocked(db.query).mock.calls[0];
    expect(sql).toContain('tipo = $1');
    expect(sql).toContain('variedad = $2');
    expect(sql).toContain('nombre ILIKE $3');
    expect(sql).not.toContain('Colombia');
    expect(sql).not.toContain('Espresso');
    expect(parametros).toEqual(['espresso', 'Colombia', '%Espresso%']);
  });

  it('CA-1: acepta precio máximo cero y conserva solo productos gratuitos', async () => {
    responderProductos([
      expreso,
      { ...expreso, id: 2, gramos: 0, precio_base: 0 },
    ]);

    const respuesta = await server.executeOperation({
      query: 'query { productos(filtro: { precioMax: 0 }) { id precio } }',
    });

    expect(respuesta.body.kind).toBe('single');
    if (respuesta.body.kind !== 'single') throw new Error('Respuesta inesperada');
    expect(respuesta.body.singleResult.errors).toBeUndefined();
    expect(respuesta.body.singleResult.data).toEqual({
      productos: [{ id: '2', precio: 0 }],
    });
  });

  it('CA-2: calcula el precio de producto(id) con el dominio', async () => {
    responderProductos([expreso]);

    const respuesta = await server.executeOperation({
      query: 'query Producto($id: ID!) { producto(id: $id) { id nombre precio } }',
      variables: { id: '1' },
    });

    expect(respuesta.body.kind).toBe('single');
    if (respuesta.body.kind !== 'single') throw new Error('Respuesta inesperada');
    expect(respuesta.body.singleResult.errors).toBeUndefined();
    expect(respuesta.body.singleResult.data).toEqual({
      producto: { id: '1', nombre: expreso.nombre, precio: 7360 },
    });
    expect(db.query).toHaveBeenCalledWith(
      expect.stringContaining('WHERE id = $1'),
      [1],
    );
  });

  it.each([
    {
      filtro: { origen: 'Desconocido' },
      mensaje: 'El origen no es válido.',
    },
    {
      filtro: { precioMax: -1 },
      mensaje: 'El precio máximo no es válido.',
    },
  ])('CA-3: rechaza filtros inválidos con mensaje público', async ({
    filtro,
    mensaje,
  }) => {
    const respuesta = await server.executeOperation({
      query: 'query Productos($filtro: FiltroProductos!) { productos(filtro: $filtro) { id } }',
      variables: { filtro },
    });

    expect(respuesta.body.kind).toBe('single');
    if (respuesta.body.kind !== 'single') throw new Error('Respuesta inesperada');
    expect(respuesta.body.singleResult.errors?.[0]).toMatchObject({
      message: mensaje,
      extensions: { code: 'BAD_USER_INPUT' },
    });
    expect(db.query).not.toHaveBeenCalled();
  });

  it('CA-3: rechaza ID fuera del rango de PostgreSQL sin consultar la base', async () => {
    responderProductos([]);

    const respuesta = await server.executeOperation({
      query: 'query Producto($id: ID!) { producto(id: $id) { id } }',
      variables: { id: '2147483648' },
    });

    expect(respuesta.body.kind).toBe('single');
    if (respuesta.body.kind !== 'single') throw new Error('Respuesta inesperada');
    expect(respuesta.body.singleResult.errors?.[0]).toMatchObject({
      message: 'El identificador del producto no es válido.',
      extensions: { code: 'BAD_USER_INPUT' },
    });
    expect(db.query).not.toHaveBeenCalled();
  });

  it('CA-3: acepta el ID máximo y devuelve null si no existe', async () => {
    responderProductos([]);

    const respuesta = await server.executeOperation({
      query: 'query Producto($id: ID!) { producto(id: $id) { id } }',
      variables: { id: '2147483647' },
    });

    expect(respuesta.body.kind).toBe('single');
    if (respuesta.body.kind !== 'single') throw new Error('Respuesta inesperada');
    expect(respuesta.body.singleResult.errors).toBeUndefined();
    expect(respuesta.body.singleResult.data).toEqual({ producto: null });
    expect(db.query).toHaveBeenCalledWith(expect.any(String), [2147483647]);
  });
});
