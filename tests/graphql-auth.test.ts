
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

const usuarioValido = {
  id: 1,
  username: 'usuario_prueba',
  password: 'hash-no-utilizado',
  rol: 'cliente' as const,
  nombre: 'Usuario de prueba',
  creado_en: new Date(),
};

describe('Autenticación GraphQL', () => {
  const agente = request.agent(app);

  beforeEach(() => {
    sesiones.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    sesiones.clear();
  });

  async function obtenerTokenCsrf(): Promise<string> {
    const respuesta = await agente.get('/api/csrf-token');

    expect(respuesta.status).toBe(200);

    const token = respuesta.body.csrfToken ?? respuesta.body.token;

    expect(token).toEqual(expect.any(String));

    return token;
  }

  async function ejecutarMutacion(
    query: string,
    token: string,
  ) {
    return agente
      .post('/graphql')
      .set('X-CSRF-Token', token)
      .send({ query });
  }

  it('permite iniciar sesión con credenciales válidas', async () => {
    vi.mocked(usuariosService.autenticar).mockResolvedValue(usuarioValido);

    const token = await obtenerTokenCsrf();

    const respuesta = await ejecutarMutacion(
      `mutation {
        login(usuario: "usuario_prueba", contrasena: "correcta") {
          id
          usuario
          rol
        }
      }`,
      token,
    );

    expect(respuesta.body.errors).toBeUndefined();
    expect(respuesta.body.data.login).toEqual({
      id: '1',
      usuario: 'usuario_prueba',
      rol: 'CLIENTE',
    });

    expect(respuesta.headers['set-cookie']).toBeDefined();
    expect(sesiones.size).toBe(1);
  });

  it('rechaza credenciales incorrectas', async () => {
    vi.mocked(usuariosService.autenticar).mockResolvedValue(null);

    const token = await obtenerTokenCsrf();

    const respuesta = await ejecutarMutacion(
      `mutation {
        login(usuario: "usuario_prueba", contrasena: "incorrecta") {
          id
          usuario
          rol
        }
      }`,
      token,
    );

    expect(respuesta.body.errors).toBeDefined();
    expect(respuesta.body.errors[0].extensions.code).toBe('UNAUTHENTICATED');
    expect(sesiones.size).toBe(0);
    });

  it('conserva la sesión del login HTTP al consultar GraphQL', async () => {
  vi.mocked(usuariosService.autenticar).mockResolvedValue(usuarioValido);

  const token = await obtenerTokenCsrf();

  const login = await agente
    .post('/api/auth/login')
    .send({
      username: 'usuario_prueba',
      password: 'correcta',
      _csrf: token,
    });

  expect(login.status).toBe(200);
  expect(login.headers['set-cookie']).toBeDefined();

  const respuesta = await agente
    .post('/graphql')
    .send({
      query: `query {
        yo {
          id
          usuario
          rol
        }
      }`,
    });

  expect(respuesta.body.errors).toBeUndefined();
  expect(respuesta.body.data.yo).toEqual({
    id: '1',
    usuario: 'usuario_prueba',
    rol: 'CLIENTE',
  });
});

  it('devuelve el usuario de la sesión mediante yo', async () => {
    vi.mocked(usuariosService.autenticar).mockResolvedValue(usuarioValido);

    const token = await obtenerTokenCsrf();

    await ejecutarMutacion(
      `mutation {
        login(usuario: "usuario_prueba", contrasena: "correcta") {
          id
        }
      }`,
      token,
    );

    const respuesta = await agente
      .post('/graphql')
      .send({
        query: `query {
          yo {
            id
            usuario
            rol
          }
        }`,
      });

    expect(respuesta.body.errors).toBeUndefined();
    expect(respuesta.body.data.yo).toEqual({
      id: '1',
      usuario: 'usuario_prueba',
      rol: 'CLIENTE',
    });
  });

  it('permite cerrar sesión e invalida la sesión existente', async () => {
    vi.mocked(usuariosService.autenticar).mockResolvedValue(usuarioValido);

    const tokenInicial = await obtenerTokenCsrf();

    await ejecutarMutacion(
      `mutation {
        login(usuario: "usuario_prueba", contrasena: "correcta") {
          id
        }
      }`,
      tokenInicial,
    );

    const tokenSesion = await obtenerTokenCsrf();

    const respuesta = await ejecutarMutacion(
      `mutation {
        logout
      }`,
      tokenSesion,
    );

    expect(respuesta.body.errors).toBeUndefined();
    expect(respuesta.body.data.logout).toBe(true);
    expect(sesiones.size).toBe(0);

    const yo = await agente
      .post('/graphql')
      .send({
        query: `query {
          yo {
            id
          }
        }`,
      });

    expect(yo.body.errors).toBeUndefined();
    expect(yo.body.data.yo).toBeNull();
  });
});
