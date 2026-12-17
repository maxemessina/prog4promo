import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

import app from '../src/app';
import { pool } from '../src/db';

const { resolverPedido } = vi.hoisted(() => ({
  resolverPedido: vi.fn(() => null),
}));

vi.mock('../src/graphql/resolvers/query', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/graphql/resolvers/query')>();
  return {
    ...original,
    queryResolvers: { ...original.queryResolvers, pedido: resolverPedido },
  };
});

describe('Limite de profundidad GraphQL', () => {
  it('CA-1: admite seis niveles y rechaza siete antes de ejecutar resolvers', async () => {
    resolverPedido.mockClear();
    const permitida = await request(app).post('/graphql').send({
      query: 'query { pedido(id: "1") { mesa { pedidos { mesa { pedidos { id } } } } } }',
    });

    expect(permitida.status).toBe(200);
    expect(permitida.body.errors).toBeUndefined();
    expect(resolverPedido).toHaveBeenCalledTimes(1);

    resolverPedido.mockClear();
    const rechazada = await request(app).post('/graphql').send({
      query: 'query { pedido(id: "1") { mesa { pedidos { mesa { pedidos { mesa { id } } } } } } }',
    });

    expect(resolverPedido).not.toHaveBeenCalled();
    expect(rechazada.body.data).toBeUndefined();
    expect(rechazada.body.errors).toEqual(expect.arrayContaining([
      expect.objectContaining({ extensions: expect.objectContaining({ code: 'BAD_USER_INPUT' }) }),
    ]));
  });

  it('CA-2: cuenta fragmentos y rechaza antes de consultar la base', async () => {
    resolverPedido.mockClear();
    const consultaSql = vi.spyOn(pool, 'query').mockImplementation(() => {
      throw new Error('No se esperaba una consulta SQL');
    });

    try {
      const response = await request(app).post('/graphql').send({
        query: `
          query { pedido(id: "1") { ...PrimerFragmento } }
          fragment PrimerFragmento on Pedido { mesa { pedidos { ...SegundoFragmento } } }
          fragment SegundoFragmento on Pedido { mesa { pedidos { mesa { id } } } }
        `,
      });

      expect(resolverPedido).not.toHaveBeenCalled();
      expect(consultaSql).not.toHaveBeenCalled();
      expect(response.body.data).toBeUndefined();
      expect(response.body.errors).toEqual(expect.arrayContaining([
        expect.objectContaining({ extensions: expect.objectContaining({ code: 'BAD_USER_INPUT' }) }),
      ]));
    } finally {
      consultaSql.mockRestore();
    }
  });
});
