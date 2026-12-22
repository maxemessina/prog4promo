import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import app from '../src/app';

const resolvers = vi.hoisted(() => ({
  productos: vi.fn(() => []),
  pedidos: vi.fn(() => []),
  resenas: vi.fn(() => []),
  usuarios: vi.fn(() => []),
  reportePorOrigen: vi.fn(() => []),
  pedido: vi.fn(() => ({ mesa: { pedidos: () => [] } })),
}));

vi.mock('../src/graphql/resolvers/query', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/graphql/resolvers/query')>();
  return { ...original, queryResolvers: { ...original.queryResolvers, ...resolvers } };
});

describe('Limites de listas GraphQL', () => {
  beforeEach(() => {
    for (const resolver of Object.values(resolvers)) resolver.mockClear();
  });

  it.each([
    ['productos', 'id'],
    ['pedidos', 'id'],
    ['resenas', 'id'],
    ['usuarios', 'id'],
    ['reportePorOrigen', 'origen'],
  ] as const)('CA-2: %s usa 20, admite 100 y rechaza 101', async (campo, seleccion) => {
    const porDefecto = await request(app).post('/graphql').send({
      query: `query { ${campo} { ${seleccion} } }`,
    });

    expect(porDefecto.status).toBe(200);
    expect(porDefecto.body.errors).toBeUndefined();
    expect(resolvers[campo]).toHaveBeenCalledWith(
      undefined, expect.objectContaining({ limit: 20 }), expect.anything(), expect.anything(),
    );

    const consulta = `query Lista($limite: Int) { ${campo}(limit: $limite) { ${seleccion} } }`;
    const permitido = await request(app).post('/graphql').send({ query: consulta, variables: { limite: 100 } });
    expect(permitido.status).toBe(200);
    expect(permitido.body.errors).toBeUndefined();
    expect(resolvers[campo]).toHaveBeenLastCalledWith(
      undefined, expect.objectContaining({ limit: 100 }), expect.anything(), expect.anything(),
    );

    resolvers[campo].mockClear();
    const rechazado = await request(app).post('/graphql').send({ query: consulta, variables: { limite: 101 } });
    expect(rechazado.body.data).toBeUndefined();
    expect(rechazado.body.errors).toEqual(expect.arrayContaining([
      expect.objectContaining({ extensions: expect.objectContaining({ code: 'BAD_USER_INPUT' }) }),
    ]));
    expect(resolvers[campo]).not.toHaveBeenCalled();
  });

  it('CA-2: rechaza el limite 101 en Mesa.pedidos antes de ejecutar la raiz', async () => {
    const response = await request(app).post('/graphql').send({
      query: 'query { pedido(id: "1") { mesa { pedidos(limit: 101) { id } } } }',
    });

    expect(response.body.data).toBeUndefined();
    expect(response.body.errors).toEqual(expect.arrayContaining([
      expect.objectContaining({ extensions: expect.objectContaining({ code: 'BAD_USER_INPUT' }) }),
    ]));
    expect(resolvers.pedido).not.toHaveBeenCalled();
  });
});
