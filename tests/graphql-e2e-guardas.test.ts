import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ connect: vi.fn(), query: vi.fn() }));
vi.mock('../src/db', () => ({
  pool: { connect: mocks.connect, query: mocks.query },
  query: mocks.query,
}));

import { pool } from '../src/db';
import { resetearDatosE2E, sembrarDatosE2E } from '../src/e2e/fixtures';

describe('CA-1: protección de las operaciones E2E', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.connect.mockRejectedValue(new Error('Acceso inesperado a la base'));
    mocks.query.mockRejectedValue(new Error('Acceso inesperado a la base'));
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('E2E_ALLOW_RESET', 'true');
    vi.stubEnv('DB_NAME', 'origen_e2e');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it.each([
    ['NODE_ENV', 'production'],
    ['E2E_ALLOW_RESET', 'false'],
    ['DB_NAME', 'origen'],
  ])('rechaza ambas operaciones si %s es %s', async (variable, valor) => {
    vi.stubEnv(variable, valor);
    await expect(resetearDatosE2E()).rejects.toMatchObject({
      extensions: { code: 'FORBIDDEN' },
    });
    await expect(sembrarDatosE2E()).rejects.toMatchObject({
      extensions: { code: 'FORBIDDEN' },
    });
    expect(pool.connect).not.toHaveBeenCalled();
    expect(pool.query).not.toHaveBeenCalled();
  });

  it.each(['resetearE2E', 'sembrarE2E'])(
    'no expone %s en el esquema de producción',
    async (campo) => {
      vi.stubEnv('NODE_ENV', 'production');
      vi.resetModules();
      const app = (await import('../src/app')).default;
      const agente = request.agent(app);
      const csrf = await agente.post('/graphql').send({ query: 'query TokenCsrf { tokenCsrf }' });
      const respuesta = await agente.post('/graphql')
        .set('X-CSRF-Token', csrf.body.data.tokenCsrf)
        .send({ query: `mutation { ${campo} }` });
      expect(respuesta.status).toBe(400);
      expect(respuesta.body.data).toBeUndefined();
      expect(respuesta.body.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT');
      expect(pool.connect).not.toHaveBeenCalled();
      expect(pool.query).not.toHaveBeenCalled();
    },
  );

  it('no permite reiniciar los datos sin una sesión administradora', async () => {
    vi.resetModules();
    const app = (await import('../src/app')).default;
    const agente = request.agent(app);
    const csrf = await agente.post('/graphql').send({ query: 'query TokenCsrf { tokenCsrf }' });
    const respuesta = await agente.post('/graphql')
      .set('X-CSRF-Token', csrf.body.data.tokenCsrf)
      .send({ query: 'mutation { resetearE2E }' });
    expect(respuesta.body.errors?.[0]?.extensions?.code).toBe('FORBIDDEN');
    expect(pool.connect).not.toHaveBeenCalled();
  });
});
