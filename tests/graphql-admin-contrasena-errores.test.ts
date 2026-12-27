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

describe('TFGCO-17 CA-9: errores al cambiar la contrasena propia', () => {
  let idSesion: string;
  let token: string;

  beforeEach(() => {
    sesiones.clear();
    vi.resetAllMocks();
    idSesion = randomBytes(32).toString('hex');
    token = randomBytes(32).toString('hex');
    const ahora = Date.now();
    sesiones.set(idSesion, {
      usuario: { id: 1, username: 'admin-prueba', rol: 'admin', nombre: null },
      creadaEn: ahora,
      expiraEn: ahora + 60_000,
      csrfToken: token,
    });
  });

  afterEach(() => {
    sesiones.clear();
  });

  function cambiar(nueva: string) {
    return request(app).post('/graphql')
      .set('Cookie', `sid=${idSesion}`)
      .set('X-CSRF-Token', token)
      .send({
        query: 'mutation CambiarMiContrasena($nueva: String!) { cambiarMiContrasena(nueva: $nueva) }',
        variables: { nueva },
      });
  }

  it.each(['', '   '])('rechaza una contrasena vacia sin actualizar', async (nueva) => {
    const respuesta = await cambiar(nueva);
    expect(respuesta.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
    expect(db.query).not.toHaveBeenCalled();
  });

  it('no informa exito si la cuenta ya no existe', async () => {
    vi.mocked(db.query).mockResolvedValue({
      command: 'UPDATE', rowCount: 0, oid: 0, fields: [], rows: [],
    });
    const respuesta = await cambiar('clave-nueva-prueba');
    expect(respuesta.body.errors[0].extensions.code).toBe('NOT_FOUND');
    expect(respuesta.body.data).toBeNull();
  });

  it('oculta errores internos y no informa exito si falla la base', async () => {
    vi.mocked(db.query).mockRejectedValue(new Error('detalle-interno-de-prueba'));
    const respuesta = await cambiar('clave-nueva-prueba');
    expect(respuesta.body.errors[0].extensions.code).toBe('INTERNAL_SERVER_ERROR');
    expect(respuesta.body.data).toBeNull();
    expect(JSON.stringify(respuesta.body)).not.toContain('detalle-interno-de-prueba');
  });
});
