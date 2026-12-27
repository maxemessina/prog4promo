import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';

import app from '../src/app';
import { sesiones } from '../src/middleware/sesion';

describe('TFGCO-17 CA-10: diagnostico administrativo seguro', () => {
  afterEach(() => {
    sesiones.clear();
  });

  it('devuelve solo mensaje y version generales al administrador', async () => {
    const idSesion = randomBytes(32).toString('hex');
    const ahora = Date.now();
    sesiones.set(idSesion, {
      usuario: { id: 1, username: 'admin-prueba', rol: 'admin', nombre: null },
      creadaEn: ahora,
      expiraEn: ahora + 60_000,
      csrfToken: randomBytes(32).toString('hex'),
    });

    const respuesta = await request(app).post('/graphql')
      .set('Cookie', `sid=${idSesion}`)
      .send({ query: 'query DiagnosticoAdmin { diagnosticoAdmin { mensaje version } }' });

    expect(respuesta.body.errors).toBeUndefined();
    expect(respuesta.body.data.diagnosticoAdmin).toEqual({
      mensaje: expect.any(String),
      version: expect.any(String),
    });
    expect(respuesta.body.data.diagnosticoAdmin.mensaje).not.toBe('');
    expect(respuesta.body.data.diagnosticoAdmin.version).not.toBe('');
    expect(JSON.stringify(respuesta.body)).not.toMatch(/password|contrasena|stacktrace|node_modules|SELECT\s/i);
  });
});
