import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/db', async (importOriginal) => ({
  ...await importOriginal<typeof import('../src/db')>(),
  query: vi.fn(),
}));

import app from '../src/app';
import * as db from '../src/db';
import { sesiones } from '../src/middleware/sesion';

const usuario = {
  id: 23,
  username: 'admin-prueba-cambio',
  password: 'hash-anterior',
  rol: 'admin' as const,
  nombre: 'Administrador',
  creado_en: new Date('2026-01-01T00:00:00Z'),
};

const mutation = {
  query: 'mutation CambiarMiContrasena($nueva: String!) { cambiarMiContrasena(nueva: $nueva) }',
  variables: { nueva: 'nueva-clave-de-prueba' },
};

describe('TFGCO-17 CA-9: cambio de contrasena propia', () => {
  beforeEach(() => {
    sesiones.clear();
    vi.resetAllMocks();
  });

  afterEach(() => {
    sesiones.clear();
  });

  it('actualiza solo la cuenta de la sesion y permite ingresar con la clave nueva', async () => {
    const idSesion = randomBytes(32).toString('hex');
    const token = randomBytes(32).toString('hex');
    const ahora = Date.now();
    sesiones.set(idSesion, {
      usuario: { id: usuario.id, username: usuario.username, rol: usuario.rol, nombre: usuario.nombre },
      creadaEn: ahora,
      expiraEn: ahora + 60_000,
      csrfToken: token,
    });
    vi.mocked(db.query).mockResolvedValue({
      command: 'UPDATE', rowCount: 1, oid: 0, fields: [], rows: [usuario],
    });

    const cambio = await request(app).post('/graphql')
      .set('Cookie', `sid=${idSesion}`)
      .set('X-CSRF-Token', token)
      .send(mutation);

    expect(cambio.body.errors).toBeUndefined();
    expect(cambio.body.data).toEqual({ cambiarMiContrasena: true });
    expect(JSON.stringify(cambio.body)).not.toContain(mutation.variables.nueva);

    const actualizaciones = vi.mocked(db.query).mock.calls.filter(([sql]) => /^\s*UPDATE\s+usuarios\b/i.test(sql));
    expect(actualizaciones).toHaveLength(1);
    const [sql, parametros] = actualizaciones[0];
    const idParametro = /\bWHERE\s+id\s*=\s*\$(\d+)/i.exec(sql);
    expect(idParametro).not.toBeNull();
    expect(parametros?.[Number(idParametro?.[1]) - 1]).toBe(usuario.id);
    const posiblesHashes = (parametros ?? []).filter((valor): valor is string => typeof valor === 'string');
    const coincidencias = await Promise.all(posiblesHashes.map((hash) => bcrypt.compare(mutation.variables.nueva, hash)));
    const indiceHash = coincidencias.findIndex(Boolean);
    expect(indiceHash).toBeGreaterThanOrEqual(0);
    const hashGuardado = posiblesHashes[indiceHash];
    expect(hashGuardado).not.toBe(mutation.variables.nueva);
    expect(JSON.stringify(cambio.body)).not.toContain(hashGuardado);

    vi.mocked(db.query).mockResolvedValue({
      command: 'SELECT', rowCount: 1, oid: 0, fields: [],
      rows: [{ ...usuario, password: hashGuardado }],
    });
    const agente = request.agent(app);
    const csrf = await agente.post('/graphql').send({ query: 'query TokenCsrf { tokenCsrf }' });
    const login = await agente.post('/graphql')
      .set('X-CSRF-Token', csrf.body.data.tokenCsrf)
      .send({
        query: 'mutation Login($usuario: String!, $clave: String!) { login(usuario: $usuario, contrasena: $clave) { id rol } }',
        variables: { usuario: usuario.username, clave: mutation.variables.nueva },
      });

    expect(login.body.errors).toBeUndefined();
    expect(login.body.data.login).toEqual({ id: String(usuario.id), rol: 'ADMIN' });
    expect(JSON.stringify(login.body)).not.toContain(hashGuardado);
  });
});
