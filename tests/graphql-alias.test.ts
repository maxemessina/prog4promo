import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

import app from '../src/app';

const { resolverProducto } = vi.hoisted(() => ({
  resolverProducto: vi.fn(() => null),
}));

vi.mock('../src/graphql/resolvers/query', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/graphql/resolvers/query')>();
  return {
    ...original,
    queryResolvers: { ...original.queryResolvers, producto: resolverProducto },
  };
});

describe('Limite de alias GraphQL', () => {
  it('CA-1: admite diez alias y rechaza once antes de ejecutar la operacion', async () => {
    const campos = Array.from({ length: 11 }, (_, i) => `campo${i}: __typename`);
    const permitida = await request(app)
      .post('/graphql')
      .send({ query: `query { ${campos.slice(0, 10).join(' ')} }` });

    expect(permitida.status).toBe(200);
    expect(permitida.body.errors).toBeUndefined();
    expect(Object.keys(permitida.body.data)).toHaveLength(10);

    const rechazada = await request(app)
      .post('/graphql')
      .send({ query: `query { ${campos.join(' ')} }` });

    expect(rechazada.body.data).toBeUndefined();
    expect(rechazada.body.errors).toEqual(expect.arrayContaining([
      expect.objectContaining({ extensions: expect.objectContaining({ code: 'BAD_USER_INPUT' }) }),
    ]));
  });

  it('CA-1: incluye los alias de fragmentos expandidos en el limite', async () => {
    const response = await request(app).post('/graphql').send({
      query: `
        query {
          uno: __typename dos: __typename tres: __typename
          cuatro: __typename cinco: __typename
          ...Campos
        }
        fragment Campos on Query {
          seis: __typename siete: __typename ocho: __typename
          nueve: __typename diez: __typename once: __typename
        }
      `,
    });

    expect(response.body.data).toBeUndefined();
    expect(response.body.errors).toEqual(expect.arrayContaining([
      expect.objectContaining({ extensions: expect.objectContaining({ code: 'BAD_USER_INPUT' }) }),
    ]));
  });

  it('CA-1: no ejecuta resolvers si se supera el limite', async () => {
    resolverProducto.mockClear();
    const campos = Array.from({ length: 11 }, (_, i) => `campo${i}: __typename`);
    const response = await request(app)
      .post('/graphql')
      .send({ query: `query { ${campos.join(' ')} producto(id: "1") { id } }` });

    expect(resolverProducto).not.toHaveBeenCalled();
    expect(response.body.data).toBeUndefined();
    expect(response.body.errors).toEqual(expect.arrayContaining([
      expect.objectContaining({ extensions: expect.objectContaining({ code: 'BAD_USER_INPUT' }) }),
    ]));
  });
});
