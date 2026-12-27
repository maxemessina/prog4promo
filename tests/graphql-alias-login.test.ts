import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

import app from '../src/app';

const { login } = vi.hoisted(() => ({ login: vi.fn() }));

vi.mock('../src/graphql/resolvers/mutation', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/graphql/resolvers/mutation')>();
  return { ...original, mutationResolvers: { ...original.mutationResolvers, login } };
});

describe('CA-3: datos sensibles en el rechazo de alias', () => {
  it('rechaza una mutacion de login con 11 alias sin ejecutar ni exponer sus datos', async () => {
    const agente = request.agent(app);
    const csrf = await agente.post('/graphql').send({ query: 'query TokenCsrf { tokenCsrf }' });
    expect(csrf.status).toBe(200);
    const token = csrf.body.data.tokenCsrf;
    expect(token).toMatch(/^[a-f0-9]{64}$/);

    const clave = 'clave-ficticia-para-test';
    const campos = Array.from({ length: 11 }, (_, i) =>
      `intento${i}: login(usuario: $usuario, contrasena: $clave) { id }`,
    );
    const response = await agente.post('/graphql')
      .set('X-CSRF-Token', token)
      .send({
        query: `mutation Intentos($usuario: String!, $clave: String!) { ${campos.join(' ')} }`,
        operationName: 'Intentos',
        variables: { usuario: 'usuario-ficticio', clave },
      });

    expect(response.body.data).toBeUndefined();
    expect(response.body.errors).toEqual(expect.arrayContaining([
      expect.objectContaining({ extensions: expect.objectContaining({ code: 'BAD_USER_INPUT' }) }),
    ]));
    expect(login).not.toHaveBeenCalled();
    expect(JSON.stringify(response.body)).not.toContain(clave);
    expect(JSON.stringify(response.body)).not.toContain(token);
    expect(JSON.stringify(response.body)).not.toMatch(/stacktrace|node_modules/i);
  });
});
