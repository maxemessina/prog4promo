import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const consultas = [
  ['campo administrativo', 'query { usuarioss { id } }', 'usuarios'],
  ['campo anidado', 'query { pedido(id: "1") { estadoo } }', 'estado'],
] as const;

describe.each(['production', 'development'] as const)('Sugerencias GraphQL en %s', (entorno) => {
  let app: typeof import('../src/app').default;

  beforeAll(async () => {
    vi.resetModules();
    vi.stubEnv('NODE_ENV', entorno);
    app = (await import('../src/app')).default;
  });

  afterAll(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it.each(consultas)('CA-1 y CA-2: valida %s sin revelar detalles internos', async (_caso, query, sugerencia) => {
    const response = await request(app).post('/graphql').send({ query });

    expect(response.status).toBe(400);
    expect(response.body.data).toBeUndefined();
    expect(response.body.errors).toEqual(expect.arrayContaining([
      expect.objectContaining({
        message: expect.stringMatching(/consulta|campo|inv[aá]lid/i),
        extensions: expect.objectContaining({ code: 'BAD_USER_INPUT' }),
      }),
    ]));
    const respuesta = JSON.stringify(response.body);
    expect(respuesta).not.toMatch(/stacktrace|node_modules|select\s/i);
    if (entorno === 'production') {
      expect(respuesta).not.toContain(sugerencia);
      expect(respuesta).not.toMatch(/did you mean|quisiste decir/i);
    }
  });

  it('conserva una consulta valida', async () => {
    const response = await request(app).post('/graphql').send({ query: 'query { __typename }' });

    expect(response.status).toBe(200);
    expect(response.body.errors).toBeUndefined();
    expect(response.body.data).toEqual({ __typename: 'Query' });
  });
});
