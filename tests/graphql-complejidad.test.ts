import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import app from '../src/app';

const { resolverPedidos, resolverProducto } = vi.hoisted(() => ({
  resolverPedidos: vi.fn(() => []),
  resolverProducto: vi.fn(() => null),
}));

vi.mock('../src/graphql/resolvers/query', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/graphql/resolvers/query')>();
  return {
    ...original,
    queryResolvers: {
      ...original.queryResolvers,
      pedidos: resolverPedidos,
      producto: resolverProducto,
    },
  };
});

// pedidos: 1 + 31 * (1 + 20 * (1 + 7)) = 4992; producto: 1 + 7 = 8.
const consultaLimite = `
  pedidos(limit: 31) {
    items {
      producto { id tipo nombre tamanio gramosCafe precio __typename }
    }
  }
  producto(id: "1") { id tipo nombre tamanio gramosCafe precio __typename }
`;

describe('Presupuesto de complejidad GraphQL', () => {
  beforeEach(() => {
    resolverPedidos.mockClear();
    resolverProducto.mockClear();
  });

  it('CA-1: admite una operacion de costo 5000', async () => {
    const response = await request(app)
      .post('/graphql')
      .send({ query: `query { ${consultaLimite} }` });

    expect(response.status).toBe(200);
    expect(response.body.errors).toBeUndefined();
    expect(response.body.data).toEqual({ pedidos: [], producto: null });
    expect(resolverPedidos).toHaveBeenCalledTimes(1);
    expect(resolverProducto).toHaveBeenCalledTimes(1);
  });

  it('CA-1: rechaza costo 5001 antes de ejecutar resolvers', async () => {
    const response = await request(app)
      .post('/graphql')
      .send({ query: `query { ${consultaLimite} __typename }` });

    expect(response.body.data).toBeUndefined();
    expect(response.body.errors).toEqual(expect.arrayContaining([
      expect.objectContaining({ extensions: expect.objectContaining({ code: 'TOO_MANY_REQUESTS' }) }),
    ]));
    expect(resolverPedidos).not.toHaveBeenCalled();
    expect(resolverProducto).not.toHaveBeenCalled();
  });
});
