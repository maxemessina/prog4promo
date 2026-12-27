import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import app from '../src/app';
import config from '../src/config';
import { sesiones } from '../src/middleware/sesion';
import type { Rol } from '../src/tipos';

const PNG_1X1_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

function crearSesion(rol: Rol) {
  const id = randomBytes(32).toString('hex');
  const token = randomBytes(32).toString('hex');
  const ahora = Date.now();
  sesiones.set(id, {
    usuario: { id: 1, username: `retiro-${rol}`, rol, nombre: null },
    creadaEn: ahora,
    expiraEn: ahora + 60_000,
    csrfToken: token,
  });
  return { id, token };
}

const rutasRestRetiradas: ReadonlyArray<readonly ['get' | 'post' | 'put' | 'patch' | 'delete', string]> = [
  ['get', '/api/csrf-token'],
  ['post', '/api/auth/login'],
  ['post', '/api/auth/logout'],
  ['get', '/api/auth/yo'],
  ['get', '/api/productos'],
  ['get', '/api/productos/variedades'],
  ['get', '/api/productos/1'],
  ['post', '/api/pedidos'],
  ['get', '/api/pedidos'],
  ['get', '/api/pedidos/1'],
  ['patch', '/api/pedidos/1/estado'],
  ['get', '/api/reportes/facturacion'],
  ['get', '/api/reportes/cantidad-vendida'],
  ['get', '/api/reportes/mas-vendido'],
  ['get', '/api/reportes/ticket-promedio'],
  ['get', '/api/reportes/ventas-por-variedad'],
  ['get', '/api/comentarios'],
  ['post', '/api/comentarios'],
  ['delete', '/api/comentarios/1'],
  ['get', '/api/_diagnostico'],
  ['get', '/api/admin/usuarios'],
  ['put', '/api/admin/usuarios/1'],
  ['post', '/api/admin/productos'],
  ['put', '/api/admin/productos/1'],
  ['delete', '/api/admin/productos/1'],
  ['post', '/api/admin/cambiar-contrasena'],
  ['post', '/api/admin/probar-conexion'],
];

const archivosRoutesRetirados = [
  'src/routes/auth.routes.ts',
  'src/routes/productos.routes.ts',
  'src/routes/pedidos.routes.ts',
  'src/routes/reportes.routes.ts',
  'src/routes/comentarios.routes.ts',
  'src/routes/debug.routes.ts',
] as const;

describe('37-retiro-rest CA-18: inventario de clientes y fixtures migrados antes del retiro', () => {
  const raiz = process.cwd();

  it('CA-18: los clientes frontend y fixtures E2E no dependen de rutas REST retiradas', () => {
    const consumidores = [
      'src/public/js/graphql.js',
      'src/public/js/app.js',
      'src/public/js/admin.js',
      'frontend/src/api/api.ts',
      'e2e/fixtures.ts',
      'e2e/cliente-compra.spec.ts',
    ];
    const patronRestRetirado =
      /\/api\/(csrf-token|auth|productos|pedidos|reportes|comentarios|_diagnostico|admin\/(usuarios|productos|cambiar-contrasena|probar-conexion))/;

    for (const archivo of consumidores) {
      const contenido = readFileSync(path.join(raiz, archivo), 'utf8');
      expect(contenido, `${archivo} todavía referencia una ruta REST retirada`).not.toMatch(patronRestRetirado);
    }
  });

  it('CA-18: únicamente src/public/js/graphql.js invoca fetch en el frontend público/panel', () => {
    for (const archivo of ['src/public/js/app.js', 'src/public/js/admin.js']) {
      const contenido = readFileSync(path.join(raiz, archivo), 'utf8');
      expect(contenido, `${archivo} no debe invocar fetch directamente`).not.toMatch(/\bfetch\s*\(/);
    }
  });
});

describe('37-retiro-rest CA-19 y CA-20: contrato HTTP final con solo salud e imagenes REST', () => {
  beforeEach(() => {
    sesiones.clear();
  });

  afterEach(() => {
    sesiones.clear();
  });

  it('CA-19: conserva GET /api/salud operativo para healthcheck', async () => {
    const respuesta = await request(app).get('/api/salud');
    expect(respuesta.status).toBe(200);
    expect(respuesta.body).toMatchObject({
      ok: true,
      servicio: 'cafeteria-origen',
    });
  });

  it('CA-19: conserva POST /api/admin/imagenes con controles de sesión, rol, CSRF y validación', async () => {
    const anonimo = await request(app)
      .post('/api/admin/imagenes')
      .send({ nombre: 'foto.png', contenidoBase64: PNG_1X1_BASE64 });
    expect(anonimo.status).toBe(401);

    const cliente = crearSesion('cliente');
    const prohibido = await request(app)
      .post('/api/admin/imagenes')
      .set('Cookie', `sid=${cliente.id}`)
      .set('X-CSRF-Token', cliente.token)
      .send({ nombre: 'foto.png', contenidoBase64: PNG_1X1_BASE64 });
    expect(prohibido.status).toBe(403);

    const admin = crearSesion('admin');
    const sinCsrf = await request(app)
      .post('/api/admin/imagenes')
      .set('Cookie', `sid=${admin.id}`)
      .send({ nombre: 'foto.png', contenidoBase64: PNG_1X1_BASE64 });
    expect(sinCsrf.status).toBe(403);

    const extensionInvalida = await request(app)
      .post('/api/admin/imagenes')
      .set('Cookie', `sid=${admin.id}`)
      .set('X-CSRF-Token', admin.token)
      .send({ nombre: 'malicioso.svg', contenidoBase64: Buffer.from('<svg/>').toString('base64') });
    expect(extensionInvalida.status).toBe(400);

    const valida = await request(app)
      .post('/api/admin/imagenes')
      .set('Cookie', `sid=${admin.id}`)
      .set('X-CSRF-Token', admin.token)
      .send({ nombre: 'valida.png', contenidoBase64: PNG_1X1_BASE64 });
    expect(valida.status).toBe(200);
    expect(valida.body.url).toMatch(/^\/uploads\/.+\.png$/);

    const nombreArchivo = path.basename(String(valida.body.url));
    const rutaArchivo = path.join(config.uploadsDir, nombreArchivo);
    if (existsSync(rutaArchivo)) {
      unlinkSync(rutaArchivo);
    }
  });

  it.each(rutasRestRetiradas)(
    'CA-19: la ruta REST retirada %s %s responde 404 sin ejecutar funcionalidad',
    async (metodo, ruta) => {
      const admin = crearSesion('admin');
      const respuesta = await request(app)[metodo](ruta)
        .set('Cookie', `sid=${admin.id}`)
        .set('X-CSRF-Token', admin.token)
        .send({});

      expect(respuesta.status).toBe(404);
    },
  );

  it('CA-19: elimina los archivos de rutas REST retiradas en src/routes/', () => {
    const raiz = process.cwd();
    for (const archivo of archivosRoutesRetirados) {
      expect(existsSync(path.join(raiz, archivo)), `${archivo} todavía existe`).toBe(false);
    }
    expect(existsSync(path.join(raiz, 'src/routes/admin.routes.ts'))).toBe(true);
  });

  it('CA-20: POST /graphql mantiene el bootstrap CSRF y consultas sin depender de /api/csrf-token', async () => {
    const agente = request.agent(app);
    const bootstrap = await agente
      .post('/graphql')
      .send({ query: 'query TokenCsrf { tokenCsrf }' });

    expect(bootstrap.status).toBe(200);
    expect(bootstrap.body.errors).toBeUndefined();
    expect(bootstrap.body.data.tokenCsrf).toMatch(/^[a-f0-9]{64}$/);

    const mutacion = await agente
      .post('/graphql')
      .set('X-CSRF-Token', bootstrap.body.data.tokenCsrf)
      .send({ query: 'mutation Logout { logout }' });

    expect(mutacion.status).toBe(200);
    expect(mutacion.body.errors).toBeUndefined();
    expect(mutacion.body.data).toEqual({ logout: true });
  });
});
