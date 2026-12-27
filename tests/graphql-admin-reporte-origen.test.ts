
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

vi.mock('../src/services/reportes.service', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../src/services/reportes.service')>();

  return {
    ...actual,
    reportePorOrigen: vi.fn(),
  };
});

import app from '../src/app';
import * as usuariosService from '../src/services/usuarios.service';
import * as reportesService from '../src/services/reportes.service';
import { sesiones } from '../src/middleware/sesion';

const usuarioValido = {
  id: 1,
  username: 'usuario_prueba',
  password: 'hash-no-utilizado',
  rol: 'cliente' as const,
  nombre: 'Usuario de prueba',
  creado_en: new Date(),
};

describe('Administración GraphQL: Query.reportePorOrigen', () => {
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

  async function consultarReporte() {
    return agente.post('/graphql').send({
      query: `query {
        reportePorOrigen(desde: "2026-01-01", hasta: "2026-12-31") {
          origen
          unidades
          facturado
        }
      }`,
    });
  }

  it('rechaza a usuarios sin sesión', async () => {
    const respuesta = await consultarReporte();

    expect(respuesta.body.errors).toBeDefined();
    expect(respuesta.body.errors[0].extensions.code).toBe(
      'UNAUTHENTICATED',
    );
    expect(reportesService.reportePorOrigen).not.toHaveBeenCalled();
  });

  it.each(['cliente', 'mozo', 'barista'] as const)(
    'rechaza a usuarios con rol %s',
    async (rol) => {
      await iniciarSesion(rol);

      const respuesta = await consultarReporte();

      expect(respuesta.body.errors).toBeDefined();
      expect(respuesta.body.errors[0].extensions.code).toBe('FORBIDDEN');
      expect(reportesService.reportePorOrigen).not.toHaveBeenCalled();
    },
  );

  it('permite al administrador consultar el reporte por origen', async () => {
    await iniciarSesion('admin');

    vi.mocked(reportesService.reportePorOrigen).mockResolvedValue([
      {
        origen: 'Brasil',
        unidades: 15,
        facturado: 45000,
      },
      {
        origen: 'Colombia',
        unidades: 10,
        facturado: 38000,
      },
    ]);

    const respuesta = await consultarReporte();

    expect(respuesta.body.errors).toBeUndefined();

    expect(respuesta.body.data.reportePorOrigen).toEqual([
      {
        origen: 'Brasil',
        unidades: 15,
        facturado: 45000,
      },
      {
        origen: 'Colombia',
        unidades: 10,
        facturado: 38000,
      },
    ]);

    expect(reportesService.reportePorOrigen).toHaveBeenCalledOnce();
    expect(reportesService.reportePorOrigen).toHaveBeenCalledWith(
      '2026-01-01',
      '2026-12-31',
      20,
    );
  });
});
