
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

vi.mock('../src/services/usuarios.service', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../src/services/usuarios.service')>();

  return {
    ...actual,
    autenticar: vi.fn(),
    cambiarRol: vi.fn(),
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

describe('Administración GraphQL: Mutation.cambiarRol', () => {
  let agente: ReturnType<typeof request.agent>;

  beforeEach(() => {
    sesiones.clear();
    vi.clearAllMocks();
    agente = request.agent(app);
  });

  afterEach(() => {
    sesiones.clear();
  });

  async function obtenerTokenCsrf(): Promise<string> {
    const respuesta = await agente
      .post('/graphql')
      .send({ query: 'query TokenCsrf { tokenCsrf }' });

    expect(respuesta.status).toBe(200);

    const token = respuesta.body.data?.tokenCsrf;

    expect(token).toEqual(expect.any(String));

    return token;
  }

  async function iniciarSesion(
    rol: 'admin' | 'cliente' | 'mozo' | 'barista',
  ) {
    vi.mocked(usuariosService.autenticar).mockResolvedValue({
      ...usuarioValido,
      rol,
    });

    const token = await obtenerTokenCsrf();

    const respuesta = await agente
      .post('/graphql')
      .set('X-CSRF-Token', token)
      .send({
        query: `mutation {
          login(usuario: "usuario_prueba", contrasena: "correcta") {
            id
            usuario
            rol
          }
        }`,
      });

    expect(respuesta.body.errors).toBeUndefined();
    expect(respuesta.body.data.login).toBeDefined();
  }

  async function cambiarRol(usuarioId: string, rol = 'BARISTA') {
  const token = await obtenerTokenCsrf();

  return agente
    .post('/graphql')
    .set('X-CSRF-Token', token)
    .send({
      query: `mutation {
        cambiarRol(usuarioId: "${usuarioId}", rol: ${rol}) {
          id
          usuario
          rol
        }
      }`,
    });
}

  it('rechaza a usuarios sin sesión', async () => {
    const respuesta = await cambiarRol('2');

    expect(respuesta.body.errors[0].extensions.code).toBe(
      'UNAUTHENTICATED',
    );
    expect(usuariosService.cambiarRol).not.toHaveBeenCalled();
  });

  it.each(['cliente', 'mozo', 'barista'] as const)(
    'rechaza a usuarios con rol %s',
    async (rol) => {
      await iniciarSesion(rol);

      const respuesta = await cambiarRol('2');

      expect(respuesta.body.errors[0].extensions.code).toBe('FORBIDDEN');
      expect(usuariosService.cambiarRol).not.toHaveBeenCalled();
    },
  );

  it('permite al administrador cambiar el rol de otro usuario', async () => {
    await iniciarSesion('admin');

    vi.mocked(usuariosService.cambiarRol).mockResolvedValue({
      ...usuarioValido,
      id: 2,
      username: 'otro_usuario',
      rol: 'barista',
    });

    const respuesta = await cambiarRol('2', 'BARISTA');

    expect(respuesta.body.errors).toBeUndefined();
    expect(respuesta.body.data.cambiarRol).toEqual({
      id: '2',
      usuario: 'otro_usuario',
      rol: 'BARISTA',
    });

    expect(usuariosService.cambiarRol).toHaveBeenCalledWith(2, 'barista');
  });

  it('impide que el administrador cambie su propio rol', async () => {
    await iniciarSesion('admin');

    const respuesta = await cambiarRol('1', 'CLIENTE');

    expect(respuesta.body.errors[0].extensions.code).toBe('FORBIDDEN');
    expect(usuariosService.cambiarRol).not.toHaveBeenCalled();
  });

  it('devuelve NOT_FOUND cuando el usuario no existe', async () => {
    await iniciarSesion('admin');

    vi.mocked(usuariosService.cambiarRol).mockResolvedValue(null);

    const respuesta = await cambiarRol('99');

    expect(respuesta.body.errors[0].extensions.code).toBe('NOT_FOUND');
    expect(usuariosService.cambiarRol).toHaveBeenCalledWith(99, 'barista');
  });
});
