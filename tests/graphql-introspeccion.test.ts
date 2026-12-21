import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const consultas = [
  ['__schema', 'query { __schema { queryType { name } } }', { __schema: { queryType: { name: 'Query' } } }],
  ['__type', 'query { __type(name: "Query") { name } }', { __type: { name: 'Query' } }],
  [
    'alias',
    'query { esquema: __schema { queryType { name } } tipo: __type(name: "Query") { name } }',
    { esquema: { queryType: { name: 'Query' } }, tipo: { name: 'Query' } },
  ],
  [
    'fragmento',
    'query { ...Introspeccion } fragment Introspeccion on Query { __schema { queryType { name } } __type(name: "Query") { name } }',
    { __schema: { queryType: { name: 'Query' } }, __type: { name: 'Query' } },
  ],
] as const;

describe.each(['production', 'development'] as const)('Introspeccion GraphQL en %s', (entorno) => {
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

  it.each(consultas)('CA-1 y CA-2: controla %s segun el entorno', async (_caso, query, datos) => {
    const response = await request(app).post('/graphql').send({ query });

    if (entorno === 'production') {
      expect(response.status).toBe(400);
      expect(response.body.data).toBeUndefined();
      expect(response.body.errors).toEqual(expect.arrayContaining([
        expect.objectContaining({
          message: expect.any(String),
          extensions: expect.objectContaining({ code: 'BAD_USER_INPUT' }),
        }),
      ]));
      expect(JSON.stringify(response.body)).not.toMatch(/stacktrace|queryType|"fields"/i);
    } else {
      expect(response.status).toBe(200);
      expect(response.body.errors).toBeUndefined();
      expect(response.body.data).toEqual(datos);
    }
  });

  it('CA-3: conserva __typename para operaciones ordinarias', async () => {
    const response = await request(app).post('/graphql').send({ query: 'query { __typename }' });

    expect(response.status).toBe(200);
    expect(response.body.errors).toBeUndefined();
    expect(response.body.data).toEqual({ __typename: 'Query' });
  });

  if (entorno === 'production') {
    it('CA-1: no sirve una interfaz GraphQL interactiva', async () => {
      const response = await request(app).get('/graphql').set('Accept', 'text/html');

      expect(response.status).not.toBe(200);
      expect(response.text).not.toMatch(/apollo sandbox|graphql playground/i);
    });
  }
});
