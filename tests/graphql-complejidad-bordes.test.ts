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

const consultaConVariable = `
  query Costo($limite: Int = 31) {
    pedidos(limit: $limite) {
      items { producto { ...DatosProducto } }
    }
    producto(id: "1") { ...DatosProducto }
  }
  fragment DatosProducto on Producto { id tipo nombre tamanio gramosCafe precio __typename }
`;

describe('Complejidad con variables y fragmentos', () => {
  beforeEach(() => {
    resolverPedidos.mockClear();
    resolverProducto.mockClear();
  });

  it('CA-1 y CA-3: calcula por solicitud con valores variables y fragmentos', async () => {
    const ejecutar = (variables: Record<string, unknown>) => request(app)
      .post('/graphql')
      .send({ query: consultaConVariable, variables });

    const permitido = await ejecutar({});
    expect(permitido.status).toBe(200);
    expect(permitido.body.errors).toBeUndefined();
    expect(resolverPedidos).toHaveBeenCalledTimes(1);

    resolverPedidos.mockClear();
    resolverProducto.mockClear();
    const rechazado = await ejecutar({ limite: 32 });
    expect(rechazado.body.data).toBeUndefined();
    expect(rechazado.body.errors).toEqual(expect.arrayContaining([
      expect.objectContaining({ extensions: expect.objectContaining({ code: 'TOO_MANY_REQUESTS' }) }),
    ]));
    expect(resolverPedidos).not.toHaveBeenCalled();
    expect(resolverProducto).not.toHaveBeenCalled();
  });

  it('CA-3: suma cada uso de fragmentos y alias en listas anidadas', async () => {
    const response = await request(app).post('/graphql').send({
      query: `
        query {
          primero: pedidos(limit: 31) { ...PedidoCompleto }
          segundo: pedidos(limit: 31) { ...PedidoCompleto }
        }
        fragment PedidoCompleto on Pedido {
          items { producto { id tipo nombre tamanio gramosCafe precio __typename } }
        }
      `,
    });

    expect(response.body.data).toBeUndefined();
    expect(response.body.errors).toEqual(expect.arrayContaining([
      expect.objectContaining({ extensions: expect.objectContaining({ code: 'TOO_MANY_REQUESTS' }) }),
    ]));
    expect(resolverPedidos).not.toHaveBeenCalled();
  });

  it('CA-1: conserva el rechazo de variables invalidas sin ejecutar resolvers', async () => {
    const response = await request(app).post('/graphql').send({
      query: consultaConVariable,
      variables: { limite: 'invalido' },
    });

    expect(response.body.data).toBeUndefined();
    expect(response.body.errors).toEqual(expect.arrayContaining([
      expect.objectContaining({ extensions: expect.objectContaining({ code: 'BAD_USER_INPUT' }) }),
    ]));
    expect(resolverPedidos).not.toHaveBeenCalled();
    expect(resolverProducto).not.toHaveBeenCalled();
  });
});
