import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

import app from '../src/app';

vi.mock('../src/graphql/resolvers/query', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/graphql/resolvers/query')>();
  return {
    ...original,
    queryResolvers: { ...original.queryResolvers, pedido: () => null },
  };
});

describe('Profundidad con fragmentos', () => {
  it('CA-2: evalua un fragmento compartido tambien en su ruta mas profunda', async () => {
    const response = await request(app).post('/graphql').send({
      query: `
        query {
          pedido(id: "1") {
            mesa { pedidos { mesa { pedidos { ...Detalle } } } }
            ...Detalle
          }
        }
        fragment Detalle on Pedido { mesa { id } }
      `,
    });

    expect(response.body.data).toBeUndefined();
    expect(response.body.errors).toEqual(expect.arrayContaining([
      expect.objectContaining({ extensions: expect.objectContaining({ code: 'BAD_USER_INPUT' }) }),
    ]));
  });

  it('CA-2: admite fragmentos en linea sin contarlos como niveles', async () => {
    const response = await request(app).post('/graphql').send({
      query: `
        query {
          pedido(id: "1") {
            ... on Pedido { mesa { pedidos { ... on Pedido { mesa { pedidos { id } } } } } }
          }
        }
      `,
    });

    expect(response.status).toBe(200);
    expect(response.body.errors).toBeUndefined();
    expect(response.body.data).toEqual({ pedido: null });
  });

  it('CA-2: rechaza fragmentos ciclicos sin quedar en un bucle', async () => {
    const response = await request(app).post('/graphql').send({
      query: 'query { pedido(id: "1") { ...A } } fragment A on Pedido { ...B } fragment B on Pedido { ...A }',
    });

    expect(response.body.data).toBeUndefined();
    expect(response.body.errors).toEqual(expect.arrayContaining([
      expect.objectContaining({ extensions: expect.objectContaining({ code: 'BAD_USER_INPUT' }) }),
    ]));
  });
});
