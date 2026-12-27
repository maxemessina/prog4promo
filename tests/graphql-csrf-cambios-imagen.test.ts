import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/services/usuarios.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/services/usuarios.service')>();
  return { ...actual, autenticar: vi.fn() };
});

import app from '../src/app';
import config from '../src/config';
import { sesiones } from '../src/middleware/sesion';
import * as usuarios from '../src/services/usuarios.service';

const consultaToken = { query: 'query TokenCsrf { tokenCsrf }' };
const login = {
  query: 'mutation Login($usuario: String!, $clave: String!) { login(usuario: $usuario, contrasena: $clave) { id rol } }',
  variables: { usuario: 'admin-prueba-csrf', clave: 'clave-prueba' },
};
const logout = { query: 'mutation Logout { logout }' };
const imagen = {
  nombre: 'prueba.png',
  contenidoBase64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
};

type Agente = ReturnType<typeof request.agent>;

async function obtenerToken(agente: Agente): Promise<string> {
  const respuesta = await agente.post('/graphql').send(consultaToken);
  expect(respuesta.body.errors).toBeUndefined();
  expect(respuesta.status).toBe(200);
  expect(respuesta.body.data.tokenCsrf).toEqual(expect.any(String));
  expect(respuesta.body.data.tokenCsrf).not.toBe('');
  return respuesta.body.data.tokenCsrf;
}

async function iniciarSesion(agente: Agente, token: string): Promise<void> {
  const respuesta = await agente.post('/graphql').set('X-CSRF-Token', token).send(login);
  expect(respuesta.status).toBe(200);
  expect(respuesta.body.errors).toBeUndefined();
  expect(respuesta.body.data.login.rol).toBe('ADMIN');
}

describe('TFGCO-17: cambios de sesion y proteccion de imagenes', () => {
  beforeEach(() => {
    sesiones.clear();
    vi.clearAllMocks();
    vi.mocked(usuarios.autenticar).mockResolvedValue({
      id: 1,
      username: 'admin-prueba-csrf',
      password: 'hash-de-prueba',
      rol: 'admin',
      nombre: 'Administrador',
      creado_en: new Date(),
    });
  });

  afterEach(() => {
    sesiones.clear();
    vi.restoreAllMocks();
  });

  it('CA-13: renueva el contexto al entrar y salir y rechaza el token anterior', async () => {
    const agente = request.agent(app);
    const tokenAnonimo = await obtenerToken(agente);
    await iniciarSesion(agente, tokenAnonimo);

    const tokenSesion = await obtenerToken(agente);
    expect(tokenSesion).not.toBe(tokenAnonimo);
    const anteriorTrasLogin = await agente.post('/graphql')
      .set('X-CSRF-Token', tokenAnonimo).send(logout);
    expect(anteriorTrasLogin.status).toBe(403);

    const cierre = await agente.post('/graphql')
      .set('X-CSRF-Token', tokenSesion).send(logout);
    expect(cierre.status).toBe(200);
    expect(cierre.body.errors).toBeUndefined();
    expect(cierre.body.data.logout).toBe(true);

    const tokenTrasLogout = await obtenerToken(agente);
    expect(tokenTrasLogout).not.toBe(tokenSesion);
    const anteriorTrasLogout = await agente.post('/graphql')
      .set('X-CSRF-Token', tokenSesion).send(logout);
    expect(anteriorTrasLogout.status).toBe(403);

    const cierreAnonimo = await agente.post('/graphql')
      .set('X-CSRF-Token', tokenTrasLogout).send(logout);
    expect(cierreAnonimo.status).toBe(200);
    expect(cierreAnonimo.body.errors).toBeUndefined();
    expect(cierreAnonimo.body.data.logout).toBe(true);
  });

  it.each(['ausente', 'invalido', 'contexto anterior', 'origen ajeno'] as const)(
    'CA-15: rechaza mutacion e imagen con %s antes de sus efectos',
    async (caso) => {
      const escritura = vi.spyOn(fs, 'writeFileSync').mockImplementation(() => undefined);
      vi.spyOn(fs, 'mkdirSync').mockImplementation(() => undefined);
      const agente = request.agent(app);
      const tokenAnonimo = await obtenerToken(agente);
      await iniciarSesion(agente, tokenAnonimo);
      const tokenSesion = await obtenerToken(agente);
      const token = caso === 'invalido' ? '0'.repeat(64)
        : caso === 'contexto anterior' ? tokenAnonimo
          : tokenSesion;

      const mutacion = agente.post('/graphql');
      const subida = agente.post('/api/admin/imagenes');
      if (caso !== 'ausente') {
        mutacion.set('X-CSRF-Token', token);
        subida.set('X-CSRF-Token', token);
      }
      if (caso === 'origen ajeno') {
        mutacion.set('Origin', 'https://origen-invalido.example');
        subida.set('Origin', 'https://origen-invalido.example');
      }

      expect((await mutacion.send(logout)).status).toBe(403);
      expect((await subida.send(imagen)).status).toBe(403);
      expect(escritura).not.toHaveBeenCalled();
      const sesion = await agente.post('/graphql').send({ query: 'query Yo { yo { id } }' });
      expect(sesion.body.errors).toBeUndefined();
      expect(sesion.body.data.yo.id).toBe('1');
    },
  );

  it('CA-16: permite mutacion e imagen validas y conserva la validacion de archivos', async () => {
    const escritura = vi.spyOn(fs, 'writeFileSync').mockImplementation(() => undefined);
    vi.spyOn(fs, 'mkdirSync').mockImplementation(() => undefined);
    const agente = request.agent(app);
    const tokenAnonimo = await obtenerToken(agente);
    await iniciarSesion(agente, tokenAnonimo);
    const tokenSesion = await obtenerToken(agente);

    const invalida = await agente.post('/api/admin/imagenes')
      .set('X-CSRF-Token', tokenSesion)
      .send({ nombre: 'prueba.png', contenidoBase64: Buffer.from('no-es-imagen').toString('base64') });
    expect(invalida.status).toBe(400);
    expect(escritura).not.toHaveBeenCalled();

    const subida = await agente.post('/api/admin/imagenes')
      .set('X-CSRF-Token', tokenSesion).send(imagen);
    expect(subida.status).toBe(200);
    expect(subida.body.url).toMatch(/^\/uploads\/[^/]+\.png$/);
    expect(escritura).toHaveBeenCalledTimes(1);
    expect(escritura.mock.calls[0][1]).toEqual(Buffer.from(imagen.contenidoBase64, 'base64'));

    const cierre = await agente.post('/graphql')
      .set('X-CSRF-Token', tokenSesion).send(logout);
    expect(cierre.status).toBe(200);
    expect(cierre.body.errors).toBeUndefined();
    expect(cierre.body.data.logout).toBe(true);
  });

  it('CA-16: guarda una imagen valida en un directorio temporal aislado', async () => {
    const directorio = fs.mkdtempSync(path.join(os.tmpdir(), 'tfgco17-csrf-upload-'));
    const anterior = config.uploadsDir;
    config.uploadsDir = directorio;
    try {
      const agente = request.agent(app);
      const tokenAnonimo = await obtenerToken(agente);
      await iniciarSesion(agente, tokenAnonimo);
      const tokenSesion = await obtenerToken(agente);
      const subida = await agente.post('/api/admin/imagenes')
        .set('X-CSRF-Token', tokenSesion).send(imagen);

      expect(subida.status).toBe(200);
      expect(subida.body.url).toMatch(/^\/uploads\/[a-f0-9-]+\.png$/);
      const nombre = path.basename(subida.body.url);
      expect(fs.readdirSync(directorio)).toEqual([nombre]);
      expect(fs.readFileSync(path.join(directorio, nombre)))
        .toEqual(Buffer.from(imagen.contenidoBase64, 'base64'));
    } finally {
      config.uploadsDir = anterior;
      for (const nombre of fs.readdirSync(directorio)) {
        if (!/^[a-f0-9-]+\.png$/.test(nombre)) throw new Error('Archivo temporal inesperado.');
        fs.unlinkSync(path.join(directorio, nombre));
      }
      fs.rmdirSync(directorio);
    }
  });
});
