
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

const mocks = vi.hoisted(() => ({
  autenticar: vi.fn(),
  crear: vi.fn(),
  listar: vi.fn(),
}));

vi.mock('../src/services/usuarios.service', () => ({
  autenticar: mocks.autenticar,
}));

vi.mock('../src/services/comentarios.service', () => ({
  crear: mocks.crear,
  listar: mocks.listar,
}));

import app from '../src/app';
import { sesiones } from '../src/middleware/sesion';

const usuarioValido = {
  id: 1,
  username: 'usuario_prueba',
  password: 'hash',
  rol: 'cliente' as const,
  nombre: 'Usuario Prueba',
  creado_en: new Date(),
};

const resenaValida = {
  id: 10,
  autor: 'Usuario Prueba',
  texto: 'Excelente café',
  calificacion: 5,
  creado_en: new Date('2026-12-20T10:00:00Z'),
};

async function obtenerTokenCsrf(
  agente: ReturnType<typeof request.agent>
): Promise<string> {
  const respuesta = await agente
    .post('/graphql')
    .send({ query: 'query TokenCsrf { tokenCsrf }' });

  return respuesta.body.data.tokenCsrf;
}

async function iniciarSesion(
  agente: ReturnType<typeof request.agent>
): Promise<string> {
  const tokenInicial = await obtenerTokenCsrf(agente);

  const respuesta = await agente
    .post('/graphql')
    .set('X-CSRF-Token', tokenInicial)
    .send({
      query: `
        mutation {
          login(usuario: "usuario_prueba", contrasena: "correcta") {
            id
            usuario
            rol
          }
        }
      `,
    });

  expect(respuesta.body.errors).toBeUndefined();

  return obtenerTokenCsrf(agente);
}

async function crearResena(
  agente: ReturnType<typeof request.agent>,
  texto: string,
  puntaje: number,
  token: string
) {
  return agente
    .post('/graphql')
    .set('X-CSRF-Token', token)
    .send({
      query: `
        mutation CrearResena($texto: String!, $puntaje: Int!) {
          crearResena(texto: $texto, puntaje: $puntaje) {
            id
            autor
            texto
            puntaje
            creadaEn
          }
        }
      `,
      variables: { texto, puntaje },
    });
}

describe('GraphQL - Reseñas', () => {
  beforeEach(() => {
    sesiones.clear();
    vi.clearAllMocks();

    mocks.autenticar.mockResolvedValue(usuarioValido);
    mocks.crear.mockResolvedValue(resenaValida);
    mocks.listar.mockResolvedValue([resenaValida]);
  });

  afterEach(() => {
    sesiones.clear();
  });

  it('rechaza crear una reseña si el usuario no está autenticado', async () => {
    const agente = request.agent(app);
    const token = await obtenerTokenCsrf(agente);

    const respuesta = await crearResena(
      agente,
      'Excelente café',
      5,
      token
    );

    expect(respuesta.body.errors).toBeDefined();
    expect(respuesta.body.errors[0].extensions.code).toBe('UNAUTHENTICATED');
    expect(mocks.crear).not.toHaveBeenCalled();
  });

  it('crea una reseña usando el autor de la sesión', async () => {
    const agente = request.agent(app);
    const token = await iniciarSesion(agente);

    const respuesta = await crearResena(
      agente,
      'Excelente café',
      5,
      token
    );

    expect(respuesta.body.errors).toBeUndefined();
    expect(respuesta.body.data.crearResena).toMatchObject({
      id: '10',
      autor: 'Usuario Prueba',
      texto: 'Excelente café',
      puntaje: 5,
    });

    expect(mocks.crear).toHaveBeenCalledWith({
      autor: 'Usuario Prueba',
      texto: 'Excelente café',
      calificacion: 5,
    });
  });

  it.each([
    ['', 5],
    ['a'.repeat(501), 5],
    ['Texto válido', 0],
    ['Texto válido', 6],
    ['Texto válido', 1.5],
  ])('rechaza una reseña inválida: texto=%s, puntaje=%s', async (texto, puntaje) => {
    const agente = request.agent(app);
    const token = await iniciarSesion(agente);

    const respuesta = await crearResena(
      agente,
      texto,
      puntaje,
      token
    );

    expect(respuesta.body.errors).toBeDefined();
    expect(respuesta.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
    expect(mocks.crear).not.toHaveBeenCalled();
  });

  it('permite consultar las reseñas públicamente', async () => {
    const agente = request.agent(app);

    const respuesta = await agente
      .post('/graphql')
      .send({
        query: `
          query {
            resenas {
              id
              autor
              texto
              puntaje
              creadaEn
            }
          }
        `,
      });

    expect(respuesta.body.errors).toBeUndefined();
    expect(respuesta.body.data.resenas).toHaveLength(1);
    expect(respuesta.body.data.resenas[0]).toMatchObject({
      id: '10',
      autor: 'Usuario Prueba',
      texto: 'Excelente café',
      puntaje: 5,
    });

    expect(mocks.listar).toHaveBeenCalled();
  });
});
