import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ crear: vi.fn(), listar: vi.fn() }));
vi.mock('../src/services/comentarios.service', () => mocks);

import app from '../src/app';
import { sesiones } from '../src/middleware/sesion';
import type { Rol } from '../src/tipos';

const sid = 'a'.repeat(64);
const csrf = 'b'.repeat(64);

function iniciarSesion(rol: Rol) {
  sesiones.set(sid, {
    usuario: { id: 1, username: 'cliente_prueba', nombre: 'Cliente', rol },
    creadaEn: Date.now(),
    expiraEn: Date.now() + 60_000,
    csrfToken: csrf,
  });
}

function crearResena(texto: string, puntaje: number) {
  return request(app)
    .post('/graphql')
    .set('Cookie', `sid=${sid}`)
    .set('X-CSRF-Token', csrf)
    .send({
      query: `mutation CrearResena($texto: String!, $puntaje: Int!) {
        crearResena(texto: $texto, puntaje: $puntaje) { texto puntaje }
      }`,
      variables: { texto, puntaje },
    });
}

describe('TFGCO-6: límites y conservación de reseñas', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    sesiones.clear();
    mocks.crear.mockImplementation(async ({ texto, calificacion }) => ({
      id: 1,
      autor: 'Cliente',
      texto,
      calificacion,
      creado_en: new Date('2026-01-01T00:00:00Z'),
    }));
  });

  afterEach(() => {
    sesiones.clear();
  });

  it.each(['cliente', 'barista', 'admin'] as Rol[])(
    'CA-4: guarda el texto exacto de una sesión %s',
    async (rol) => {
      iniciarSesion(rol);
      const texto = '  Excelente <café>  ';
      const respuesta = await crearResena(texto, 5);

      expect(respuesta.body.errors).toBeUndefined();
      expect(respuesta.body.data.crearResena).toEqual({ texto, puntaje: 5 });
      expect(mocks.crear).toHaveBeenCalledWith({
        autor: 'Cliente',
        texto,
        calificacion: 5,
      });
    },
  );

  it.each([['a', 1], ['a'.repeat(500), 5]])(
    'CA-3: admite texto y puntaje en los límites válidos',
    async (texto, puntaje) => {
      iniciarSesion('cliente');
      const respuesta = await crearResena(texto, puntaje);

      expect(respuesta.body.errors).toBeUndefined();
      expect(respuesta.body.data.crearResena).toEqual({ texto, puntaje });
    },
  );

  it('CA-3: rechaza espacios sin guardar una reseña', async () => {
    iniciarSesion('cliente');
    const respuesta = await crearResena('   ', 5);

    expect(respuesta.body.errors[0]).toMatchObject({
      message: 'El texto debe tener entre 1 y 500 caracteres',
      extensions: { code: 'BAD_USER_INPUT' },
    });
    expect(mocks.crear).not.toHaveBeenCalled();
  });
});
