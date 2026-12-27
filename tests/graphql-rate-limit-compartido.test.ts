
import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

vi.mock('../src/services/usuarios.service', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../src/services/usuarios.service')>();

  return {
    ...actual,
    autenticar: vi.fn(),
  };
});

import app from '../src/app';
import * as usuariosService from '../src/services/usuarios.service';
import { sesiones } from '../src/middleware/sesion';

describe('Límite de intentos compartido entre REST y GraphQL', () => {
  const agente = request.agent(app);
  const usuario = 'prueba_limite_compartido';

  beforeEach(() => {
    sesiones.clear();
    vi.clearAllMocks();
    vi.mocked(usuariosService.autenticar).mockResolvedValue(null);
  });

  async function obtenerTokenCsrf(): Promise<string> {
    const respuesta = await agente
      .post('/graphql')
      .send({ query: 'query TokenCsrf { tokenCsrf }' });
    expect(respuesta.status).toBe(200);
    return respuesta.body.data.tokenCsrf;
  }

  it('bloquea tras cinco intentos fallidos de login por GraphQL', async () => {
    for (let i = 0; i < 5; i++) {
      const token = await obtenerTokenCsrf();

      const respuesta = await agente
        .post('/graphql')
        .set('X-CSRF-Token', token)
        .send({
          query: `mutation Login($usuario: String!, $contrasena: String!) {
            login(usuario: $usuario, contrasena: $contrasena) {
              id
            }
          }`,
          variables: { usuario, contrasena: 'incorrecta' },
        });

      expect(respuesta.body.errors[0].extensions.code)
        .toBe('UNAUTHENTICATED');
    }

    // El sexto intento debe quedar bloqueado.
    const token = await obtenerTokenCsrf();

    const bloqueado = await agente
      .post('/graphql')
      .set('X-CSRF-Token', token)
      .send({
        query: `mutation Login($usuario: String!, $contrasena: String!) {
          login(usuario: $usuario, contrasena: $contrasena) {
            id
          }
        }`,
        variables: { usuario, contrasena: 'incorrecta' },
      });

    expect(bloqueado.body.errors[0].extensions.code)
      .toBe('TOO_MANY_REQUESTS');

    expect(usuariosService.autenticar).toHaveBeenCalledTimes(5);
  });
});
