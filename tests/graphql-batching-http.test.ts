import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import app from '../src/app';

const { productos, logout } = vi.hoisted(() => ({
  productos: vi.fn(() => []),
  logout: vi.fn(() => true),
}));

vi.mock('../src/graphql/resolvers/query', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/graphql/resolvers/query')>();
  return { ...original, queryResolvers: { ...original.queryResolvers, productos } };
});

vi.mock('../src/graphql/resolvers/mutation', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/graphql/resolvers/mutation')>();
  return { ...original, mutationResolvers: { ...original.mutationResolvers, logout } };
});

const consulta = { query: 'query Catalogo { productos { id } }', operationName: 'Catalogo' };
const mutacion = { query: 'mutation CerrarSesion { logout }', operationName: 'CerrarSesion' };

describe('Batching HTTP GraphQL', () => {
  beforeEach(() => {
    productos.mockClear();
    logout.mockClear();
  });

  it.each([
    ['vacio', []],
    ['una operacion', [consulta]],
    ['consulta y mutacion', [consulta, mutacion]],
  ])('CA-1: rechaza el arreglo con %s sin ejecutar operaciones', async (_caso, lote) => {
    const response = await request(app).post('/graphql').send(lote);

    expect(response.status).toBe(400);
    expect(response.body.data).toBeUndefined();
    expect(productos).not.toHaveBeenCalled();
    expect(logout).not.toHaveBeenCalled();
    expect(response.body.errors).toEqual(expect.arrayContaining([
      expect.objectContaining({
        message: expect.stringMatching(/lote|solicitud|operaci[oó]n/i),
        extensions: expect.objectContaining({ code: 'BAD_USER_INPUT' }),
      }),
    ]));
    expect(JSON.stringify(response.body)).not.toMatch(/stacktrace|node_modules/i);
  });

  it('CA-2: procesa una operacion individual enviada como objeto', async () => {
    const agente = request.agent(app);
    const csrf = await agente.post('/graphql').send({ query: 'query TokenCsrf { tokenCsrf }' });
    expect(csrf.status).toBe(200);
    expect(csrf.body.data.tokenCsrf).toMatch(/^[a-f0-9]{64}$/);

    const response = await agente.post('/graphql')
      .set('X-CSRF-Token', csrf.body.data.tokenCsrf)
      .send(mutacion);

    expect(response.status).toBe(200);
    expect(response.body.errors).toBeUndefined();
    expect(response.body.data).toEqual({ logout: true });
    expect(logout).toHaveBeenCalledTimes(1);
    expect(productos).not.toHaveBeenCalled();
  });
});
