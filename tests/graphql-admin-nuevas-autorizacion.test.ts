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
import type { Rol } from '../src/tipos';

describe('TFGCO-17 CA-1: autorizacion de contrasena y diagnostico', () => {
  beforeEach(() => {
    sesiones.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    sesiones.clear();
  });

  describe.each([
    ['diagnostico', 'query DiagnosticoAdmin { diagnosticoAdmin { mensaje version } }', false],
    ['cambio de contrasena', 'mutation CambiarMiContrasena($nueva: String!) { cambiarMiContrasena(nueva: $nueva) }', true],
  ] as const)('%s', (_operacion, query, esMutacion) => {
    it.each([
      ['anonimo', null, 'UNAUTHENTICATED'],
      ['cliente', 'cliente', 'FORBIDDEN'],
      ['mozo', 'mozo', 'FORBIDDEN'],
      ['barista', 'barista', 'FORBIDDEN'],
    ] as const)('rechaza a %s', async (_nombre, rol, codigo) => {
      const agente = request.agent(app);
      let token: string;
      let idSesion: string | undefined;

      if (rol === null) {
        const csrf = await agente.post('/graphql').send({ query: 'query TokenCsrf { tokenCsrf }' });
        expect(csrf.status).toBe(200);
        token = csrf.body.data.tokenCsrf;
        expect(token).toEqual(expect.any(String));
      } else {
        idSesion = randomBytes(32).toString('hex');
        token = randomBytes(32).toString('hex');
        const ahora = Date.now();
        sesiones.set(idSesion, {
          usuario: { id: 1, username: 'usuario-prueba', rol: rol satisfies Rol, nombre: null },
          creadaEn: ahora,
          expiraEn: ahora + 60_000,
          csrfToken: token,
        });
      }

      const solicitud = agente.post('/graphql');
      if (idSesion) solicitud.set('Cookie', `sid=${idSesion}`);
      if (esMutacion) solicitud.set('X-CSRF-Token', token);
      const respuesta = await solicitud.send({
        query,
        variables: esMutacion ? { nueva: 'nueva-clave-de-prueba' } : undefined,
      });
      expect(respuesta.body.errors[0].extensions.code).toBe(codigo);
      expect(respuesta.body.data).toBeNull();
      expect(db.query).not.toHaveBeenCalled();
    });
  });
});
