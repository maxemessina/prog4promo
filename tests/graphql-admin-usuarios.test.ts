
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

vi.mock('../src/db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/db')>();
  return { ...actual, query: vi.fn() };
});

vi.mock('../src/services/usuarios.service', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../src/services/usuarios.service')>();

  return {
    ...actual,
    autenticar: vi.fn(),
    listar: vi.fn(),
  };
});

import app from '../src/app';
import * as db from '../src/db';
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

const usuariosRegistrados = [
  {
    id: 1,
    username: 'admin_prueba',
    password: 'hash-secreto',
    rol: 'admin' as const,
    nombre: 'Administrador',
    creado_en: new Date(),
  },
  {
    id: 2,
    username: 'cliente_prueba',
    password: 'otro-hash-secreto',
    rol: 'cliente' as const,
    nombre: 'Cliente',
    creado_en: new Date(),
  },
];

describe('Administración GraphQL: Query.usuarios', () => {
  let agente: ReturnType<typeof request.agent>;

  beforeEach(() => {
    sesiones.clear();
    vi.clearAllMocks();
    agente = request.agent(app);
  });

  describe('Servicio de usuarios: compatibilidad del límite', () => {
    it('conserva el listado completo para REST y aplica el límite solicitado por GraphQL', async () => {
      const servicio = await vi.importActual<typeof import('../src/services/usuarios.service')>(
        '../src/services/usuarios.service',
      );
      vi.mocked(db.query).mockResolvedValue({
        rows: [],
        command: 'SELECT',
        rowCount: 0,
        oid: 0,
        fields: [],
      });

      await servicio.listar();
      expect(db.query).toHaveBeenLastCalledWith('SELECT * FROM usuarios ORDER BY id');

      await servicio.listar(20);
      expect(db.query).toHaveBeenLastCalledWith(
        'SELECT * FROM usuarios ORDER BY id LIMIT $1',
        [20],
      );
    });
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

  async function iniciarSesion(rol: 'admin' | 'cliente' | 'mozo' | 'barista') {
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

  async function consultarUsuarios() {
    return agente.post('/graphql').send({
      query: `query {
        usuarios {
          id
          usuario
          rol
        }
      }`,
    });
  }

  it('rechaza a usuarios sin sesión', async () => {
    const respuesta = await consultarUsuarios();

    expect(respuesta.body.errors).toBeDefined();
    expect(respuesta.body.errors[0].extensions.code).toBe('UNAUTHENTICATED');
    expect(usuariosService.listar).not.toHaveBeenCalled();
  });

  it.each(['cliente', 'mozo', 'barista'] as const)(
    'rechaza a usuarios con rol %s',
    async (rol) => {
      await iniciarSesion(rol);

      const respuesta = await consultarUsuarios();

      expect(respuesta.body.errors).toBeDefined();
      expect(respuesta.body.errors[0].extensions.code).toBe('FORBIDDEN');
      expect(usuariosService.listar).not.toHaveBeenCalled();
    },
  );

  it('permite al administrador consultar los usuarios sin exponer contraseñas', async () => {
    await iniciarSesion('admin');

    vi.mocked(usuariosService.listar).mockResolvedValue(
      usuariosRegistrados,
    );

    const respuesta = await consultarUsuarios();

    expect(respuesta.body.errors).toBeUndefined();

    expect(respuesta.body.data.usuarios).toEqual([
      {
        id: '1',
        usuario: 'admin_prueba',
        rol: 'ADMIN',
      },
      {
        id: '2',
        usuario: 'cliente_prueba',
        rol: 'CLIENTE',
      },
    ]);

    expect(JSON.stringify(respuesta.body.data.usuarios)).not.toContain(
      'password',
    );
    expect(JSON.stringify(respuesta.body.data.usuarios)).not.toContain(
      'hash-secreto',
    );

    expect(usuariosService.listar).toHaveBeenCalledOnce();
    expect(usuariosService.listar).toHaveBeenCalledWith(20);

  });
  it('permite indicar un límite de usuarios', async () => {
  await iniciarSesion('admin');

  vi.mocked(usuariosService.listar).mockResolvedValue(
    usuariosRegistrados,
  );

  const respuesta = await agente.post('/graphql').send({
    query: `query {
      usuarios(limit: 5) {
        id
        usuario
        rol
      }
    }`,
  });

  expect(respuesta.body.errors).toBeUndefined();
  expect(respuesta.body.data.usuarios).toHaveLength(2);
  expect(usuariosService.listar).toHaveBeenCalledWith(5);
});
});
