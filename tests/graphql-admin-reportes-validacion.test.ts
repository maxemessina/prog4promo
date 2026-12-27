import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/db', async (importOriginal) => ({
  ...await importOriginal<typeof import('../src/db')>(),
  query: vi.fn(),
}));

import app from '../src/app';
import * as db from '../src/db';
import { sesiones } from '../src/middleware/sesion';

describe('TFGCO-17 CA-2: validacion de reportes administrativos', () => {
  let idSesion: string;

  beforeEach(() => {
    sesiones.clear();
    vi.clearAllMocks();
    idSesion = randomBytes(32).toString('hex');
    const ahora = Date.now();
    sesiones.set(idSesion, {
      usuario: { id: 1, username: 'admin-prueba', rol: 'admin', nombre: null },
      creadaEn: ahora,
      expiraEn: ahora + 60_000,
      csrfToken: randomBytes(32).toString('hex'),
    });
  });

  afterEach(() => sesiones.clear());

  it.each(['0', '-1', '2147483648', 'no-es-id'])(
    'rechaza el cursor invalido %s antes de consultar la base',
    async (despuesProductoId) => {
      const respuesta = await request(app).post('/graphql')
        .set('Cookie', `sid=${idSesion}`)
        .send({
          query: 'query Ventas($id: ID!) { ventasVariedadAdmin(variedad: "Brasil", despuesProductoId: $id) { productoId } }',
          variables: { id: despuesProductoId },
        });
      expect(respuesta.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
      expect(respuesta.body.errors[0].path).toEqual(['ventasVariedadAdmin']);
      expect(db.query).not.toHaveBeenCalled();
    },
  );

  it.each([0, 101])('rechaza el limite %s antes de consultar la base', async (limit) => {
    const respuesta = await request(app).post('/graphql')
      .set('Cookie', `sid=${idSesion}`)
      .send({
        query: 'query Ventas($limit: Int!) { ventasVariedadAdmin(variedad: "Brasil", limit: $limit) { productoId } }',
        variables: { limit },
      });
    expect(respuesta.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
    expect(db.query).not.toHaveBeenCalled();
  });
});
