import { createHash } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

import app from '../src/app';

const { logout } = vi.hoisted(() => ({ logout: vi.fn(() => true) }));

vi.mock('../src/graphql/resolvers/mutation', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/graphql/resolvers/mutation')>();
  return { ...original, mutationResolvers: { ...original.mutationResolvers, logout } };
});

describe('CA-5: CSRF con operaciones persistidas', () => {
  it('vuelve a validar el token al ejecutar una mutacion persistida', async () => {
    const agente = request.agent(app);
    const csrf = await agente.post('/graphql').send({ query: 'query TokenCsrf { tokenCsrf }' });
    expect(csrf.status).toBe(200);
    const query = 'mutation Persistida { logout }';
    const extensions = {
      persistedQuery: { version: 1, sha256Hash: createHash('sha256').update(query).digest('hex') },
    };

    const primera = await agente.post('/graphql')
      .set('X-CSRF-Token', csrf.body.data.tokenCsrf)
      .send({ query, operationName: 'Persistida', extensions });
    expect(primera.body.errors).toBeUndefined();
    expect(primera.body.data).toEqual({ logout: true });

    logout.mockClear();
    const segunda = await agente.post('/graphql').send({ operationName: 'Persistida', extensions });
    expect(segunda.status).toBe(403);
    expect(segunda.body.data).toBeUndefined();
    expect(logout).not.toHaveBeenCalled();
  });
});
