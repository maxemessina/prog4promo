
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

vi.mock('../src/services/conexion.service', () => ({
  hostPermitido: vi.fn(),
  probarConexion: vi.fn(),
}));

import app from '../src/app';
import * as usuariosService from '../src/services/usuarios.service';
import * as conexionService from '../src/services/conexion.service';
import { sesiones } from '../src/middleware/sesion';

const usuarioValido = {
  id: 1,
  username: 'usuario_prueba',
  password: 'hash-no-utilizado',
  rol: 'cliente' as const,
  nombre: 'Usuario de prueba',
  creado_en: new Date(),
};

describe('Administración GraphQL: Mutation.probarConexion', () => {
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

    return respuesta.body.data.tokenCsrf;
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
  }

  async function probarConexion(host = 'localhost') {
    const token = await obtenerTokenCsrf();

    return agente
      .post('/graphql')
      .set('X-CSRF-Token', token)
      .send({
        query: `mutation {
          probarConexion(host: "${host}")
        }`,
      });
  }

  it('rechaza a usuarios sin sesión', async () => {
    const respuesta = await probarConexion();

    expect(respuesta.body.errors[0].extensions.code).toBe('UNAUTHENTICATED');
    expect(conexionService.probarConexion).not.toHaveBeenCalled();
  });

  it.each(['cliente', 'mozo', 'barista'] as const)(
    'rechaza a usuarios con rol %s',
    async (rol) => {
      await iniciarSesion(rol);

      const respuesta = await probarConexion();

      expect(respuesta.body.errors[0].extensions.code).toBe('FORBIDDEN');
      expect(conexionService.probarConexion).not.toHaveBeenCalled();
    },
  );

  it('rechaza hosts que no están permitidos', async () => {
    await iniciarSesion('admin');

    vi.mocked(conexionService.hostPermitido).mockReturnValue(false);

    const respuesta = await probarConexion('servidor-invalido.com');

    expect(respuesta.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
    expect(conexionService.probarConexion).not.toHaveBeenCalled();
  });

  it('permite al administrador probar un host autorizado', async () => {
    await iniciarSesion('admin');

    vi.mocked(conexionService.hostPermitido).mockReturnValue(true);
    vi.mocked(conexionService.probarConexion).mockResolvedValue({
      comando: 'ping -c 3 localhost',
      salida: 'respuesta correcta',
      error: null,
    });

    const respuesta = await probarConexion();

    expect(respuesta.body.errors).toBeUndefined();
    expect(respuesta.body.data.probarConexion).toBe(true);
    expect(conexionService.probarConexion).toHaveBeenCalledWith('localhost');
  });

  it('devuelve false cuando falla la conexión', async () => {
    await iniciarSesion('admin');

    vi.mocked(conexionService.hostPermitido).mockReturnValue(true);
    vi.mocked(conexionService.probarConexion).mockResolvedValue({
      comando: 'ping -c 3 localhost',
      salida: '',
      error: 'No se pudo establecer la conexión',
    });

    const respuesta = await probarConexion();

    expect(respuesta.body.errors).toBeUndefined();
    expect(respuesta.body.data.probarConexion).toBe(false);
  });
});
