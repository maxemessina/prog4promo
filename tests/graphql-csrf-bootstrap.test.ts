import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/services/usuarios.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/services/usuarios.service')>();
  return { ...actual, autenticar: vi.fn() };
});

import app from '../src/app';
import { sesiones } from '../src/middleware/sesion';
import * as usuarios from '../src/services/usuarios.service';

const consultaToken = { query: 'query TokenCsrf { tokenCsrf }' };
const login = {
  query: 'mutation Login($usuario: String!, $contrasena: String!) { login(usuario: $usuario, contrasena: $contrasena) { id rol } }',
  variables: { usuario: 'admin-prueba', contrasena: 'clave-prueba' },
};

describe('CA-12: bootstrap CSRF por GraphQL', () => {
  beforeEach(() => {
    sesiones.clear();
    vi.clearAllMocks();
    vi.mocked(usuarios.autenticar).mockResolvedValue({
      id: 1,
      username: 'admin-prueba',
      password: 'hash-de-prueba',
      rol: 'admin',
      nombre: 'Administrador',
      creado_en: new Date(),
    });
  });

  afterEach(() => {
    sesiones.clear();
  });

  it('emite token anonimo, cookie HttpOnly y no-store para una mutacion', async () => {
    const agente = request.agent(app);
    const respuesta = await agente.post('/graphql').send(consultaToken);

    expect(respuesta.body.errors).toBeUndefined();
    expect(respuesta.status).toBe(200);
    expect(respuesta.headers['cache-control']).toContain('no-store');
    expect(respuesta.headers['set-cookie']).toEqual(
      expect.arrayContaining([expect.stringMatching(/^[^=]+=.+;\s*.*HttpOnly/i)]),
    );
    const token = respuesta.body.data.tokenCsrf;
    expect(token).toEqual(expect.any(String));
    expect(token).not.toBe('');

    const resultado = await agente.post('/graphql').set('X-CSRF-Token', token).send(login);
    expect(resultado.body.errors).toBeUndefined();
    expect(resultado.body.data.login.rol).toBe('ADMIN');
  });

  it('CA-12: los aliases de una solicitud anonima comparten el token de su cookie', async () => {
    const agente = request.agent(app);
    const respuesta = await agente.post('/graphql')
      .send({ query: 'query Tokens { primero: tokenCsrf segundo: tokenCsrf }' });

    expect(respuesta.body.errors).toBeUndefined();
    expect(respuesta.body.data.primero === respuesta.body.data.segundo).toBe(true);
    const resultado = await agente.post('/graphql')
      .set('X-CSRF-Token', respuesta.body.data.primero).send(login);
    expect(resultado.body.errors).toBeUndefined();
    expect(resultado.body.data.login.rol).toBe('ADMIN');
  });

  it('el cliente obtiene el token mediante GraphQL antes de enviar una mutacion', async () => {
    type Opciones = { body?: string; headers?: Record<string, string> };
    const fetch = vi.fn(async (url: string, opciones?: Opciones) => {
      if (url !== '/graphql') return { ok: false, status: 404, json: async () => ({}) };
      const cuerpo = JSON.parse(opciones?.body ?? '{}');
      if (cuerpo.query.includes('tokenCsrf')) {
        return { ok: true, status: 200, json: async () => ({ data: { tokenCsrf: 'token-prueba' } }) };
      }
      expect(new Headers(opciones?.headers).get('X-CSRF-Token')).toBe('token-prueba');
      return { ok: true, status: 200, json: async () => ({ data: { logout: true } }) };
    });
    const codigo = readFileSync(path.resolve(process.cwd(), 'src/public/js/graphql.js'), 'utf8');
    const ventana: { consultar?: (operacion: string) => Promise<unknown> } = {};
    vm.runInNewContext(codigo, { window: ventana, fetch, Headers, Promise });
    expect(ventana.consultar).toBeTypeOf('function');

    await expect(ventana.consultar!('mutation Logout { logout }')).resolves.toEqual({ logout: true });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls.map(([url]) => url)).toEqual(['/graphql', '/graphql']);
  });
});
