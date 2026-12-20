import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import app from '../src/app';

const { pedidos, pedido, listarPorEstado } = vi.hoisted(() => ({
  pedidos: vi.fn(() => []),
  pedido: vi.fn(() => ({ mesa: '1' })),
  listarPorEstado: vi.fn(() => []),
}
));


vi.mock('../src/graphql/resolvers/query', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/graphql/resolvers/query')>();
  return { ...original, queryResolvers: { ...original.queryResolvers, pedidos, pedido } };
});

vi.mock('../src/services/pedidos.service', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/services/pedidos.service')>();
  return { ...original, listarPorEstado };
});

describe('Limites de listas GraphQL: casos de borde', () => {
  beforeEach(() => {
    pedidos.mockClear();
    pedido.mockClear();
    listarPorEstado.mockClear();
  });

  it.each([null, 0, -1])('CA-2: rechaza el limite %s antes de resolver', async (limite) => {
    const response = await request(app).post('/graphql').send({
      query: 'query Lista($limite: Int) { pedidos(limit: $limite) { id } }',
      variables: { limite },
    });

    expect(response.body.data).toBeUndefined();
    expect(response.body.errors).toEqual(expect.arrayContaining([
      expect.objectContaining({ extensions: expect.objectContaining({ code: 'BAD_USER_INPUT' }) }),
    ]));
    expect(pedidos).not.toHaveBeenCalled();
  });

  it('CA-2: rechaza un limite invalido dentro de un fragmento antes de resolver la raiz', async () => {
    const response = await request(app).post('/graphql').send({
      query: `
        query Lista($limite: Int) { pedido(id: "1") { mesa { ...PedidosMesa } } }
        fragment PedidosMesa on Mesa { pedidos(limit: $limite) { id } }
      `,
      variables: { limite: 101 },
    });

    expect(response.body.data).toBeUndefined();
    expect(response.body.errors).toEqual(expect.arrayContaining([
      expect.objectContaining({ extensions: expect.objectContaining({ code: 'BAD_USER_INPUT' }) }),
    ]));
    expect(pedido).not.toHaveBeenCalled();
    expect(listarPorEstado).not.toHaveBeenCalled();
  });

   it.each([
    ['', 20],
    ['(limit: 100)', 100],
  ])('CA-2: Mesa.pedidos admite %s con limite efectivo %i', async (argumento, limite) => {
    const response = await request(app).post('/graphql').send({
      query: `query { pedido(id: "1") { mesa { pedidos${argumento} { id } } } }`,
    });

    expect(response.body.errors).toBeUndefined();
    expect(listarPorEstado).toHaveBeenCalledWith('1', undefined, limite);
  });
})
