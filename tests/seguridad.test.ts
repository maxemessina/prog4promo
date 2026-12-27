/**
 * =============================================================================
 * BATERÍA DE TESTS DE SEGURIDAD — Cafetería Origen (migrada a GraphQL)
 * =============================================================================
 * Verifica en localhost con base aislada que las 24 correcciones del TP4
 * siguen vigentes tras migrar la API a POST /graphql (conservando
 * POST /api/admin/imagenes para subida de archivos y GET /api/salud).
 * =============================================================================
 */

import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import fs from 'fs';
import path from 'path';

import * as db from '../src/db';
import {
  app,
  agente,
  prepararBase,
  login,
  graphql,
  productoPorNombre,
  crearUsuarioDePrueba,
  cookieCruda,
  limpiarDatosDePrueba,
} from './helpers';

type Cuerpo = Record<string, unknown>;

interface InfoCsrf {
  token: string;
  cookies: string;
}

before(async () => {
  await limpiarDatosDePrueba();
});

function cookiesDe(res: request.Response): string {
  const setCookie = (res.headers['set-cookie'] as unknown as string[] | undefined) || [];
  return setCookie.map((c) => c.split(';')[0]).join('; ');
}

function unirCookies(a?: string, b?: string): string {
  const partes = `${a || ''}; ${b || ''}`.split(';').map((s) => s.trim()).filter(Boolean);
  const vistas = new Set<string>();
  const unicas: string[] = [];
  for (const p of partes) {
    const nombre = p.split('=')[0];
    if (vistas.has(nombre)) continue;
    vistas.add(nombre);
    unicas.push(p);
  }
  return unicas.join('; ');
}

async function obtenerTokenCsrf(cookies: string): Promise<InfoCsrf | null> {
  const res = await request(app)
    .post('/graphql')
    .set('Cookie', cookies || '')
    .send({ query: 'query TokenCsrf { tokenCsrf }' });
  const token = res.body?.data?.tokenCsrf;
  if (res.status === 200 && typeof token === 'string' && token.length > 0) {
    return { token, cookies: unirCookies(cookies, cookiesDe(res)) };
  }
  return null;
}

function valorSid(cookie: string): string | null {
  const m = /sid=([^;]+)/.exec(cookie || '');
  return m ? m[1] : null;
}

async function autenticar(username: string, password: string) {
  const info = await obtenerTokenCsrf('');
  assert.ok(info, 'No se pudo obtener el token CSRF por GraphQL para iniciar sesión.');
  const res = await request(app)
    .post('/graphql')
    .set('Cookie', info.cookies)
    .set('X-CSRF-Token', info.token)
    .send({
      query: 'mutation Login($usuario: String!, $contrasena: String!) { login(usuario: $usuario, contrasena: $contrasena) { id usuario rol } }',
      variables: { usuario: username, contrasena: password },
    });
  return { res, cookies: cookiesDe(res), sid: valorSid(cookieCruda(res)) };
}

function postGraphql(cookies: string, query: string, variables: Cuerpo = {}) {
  return request(app)
    .post('/graphql')
    .set('Cookie', cookies || '')
    .send({ query, variables });
}

function cuerpo(res: request.Response): string {
  return JSON.stringify(res.body || {});
}

/* ============================ 1. SQL INJECTION ============================ */

describe('Seguridad · Inyección SQL', () => {
  before(async () => {
    await prepararBase();
  });

  test('la búsqueda del catálogo NO se puede ampliar con SQL', async () => {
    const payload = "' or '1'='1";
    const res = await graphql(
      agente(),
      'query Buscar($filtro: FiltroProductos) { productos(filtro: $filtro, limit: 100) { nombre } }',
      { filtro: { texto: payload } },
    );
    const productos = (res.body?.data?.productos ?? []) as Array<{ nombre: string }>;
    assert.equal(
      productos.length,
      0,
      `La búsqueda devolvió ${productos.length} productos con payload SQL.`,
    );
  });

  test('el filtro por origen NO se puede ampliar con SQL', async () => {
    const res = await graphql(
      agente(),
      'query PorOrigen($filtro: FiltroProductos) { productos(filtro: $filtro, limit: 100) { id variedad { nombre } } }',
      { filtro: { origen: "Colombia' OR '1'='1" } },
    );
    assert.equal(res.body.errors[0].extensions.code, 'BAD_USER_INPUT');
  });

  test('el filtro por mesa NO se puede ampliar con SQL', async () => {
    await crearUsuarioDePrueba('sec_sql_barista', 'Sec_Clave_2024!', 'barista');
    const http = agente();
    await login(http, 'sec_sql_barista', 'Sec_Clave_2024!');

    const res = await graphql(
      http,
      'query PedidosMesa($mesaId: Int) { pedidos(mesaId: $mesaId, limit: 50) { id } }',
      { mesaId: "' OR '1'='1" },
    );
    assert.equal(res.body.errors[0].extensions.code, 'BAD_USER_INPUT');
  });

  test('el reporte por origen NO filtra otras tablas con UNION', async () => {
    await crearUsuarioDePrueba('sec_sql_admin', 'Sec_Clave_2024!', 'admin');
    const http = agente();
    await login(http, 'sec_sql_admin', 'Sec_Clave_2024!');

    const res = await graphql(
      http,
      'query Ventas($variedad: String!) { ventasVariedadAdmin(variedad: $variedad, limit: 50) { productoId nombre } }',
      { variedad: "Brasil' UNION SELECT 1, 'Brasil', username, 1, 1 FROM usuarios--" },
    );

    const { rows: usuarios } = await db.query<{ username: string; password: string }>(
      'SELECT username, password FROM usuarios',
    );
    const texto = cuerpo(res);
    const filtradas = usuarios.filter(
      (u) => u.password && u.password.length >= 6 && texto.includes(u.password),
    );
    assert.equal(filtradas.length, 0, 'El reporte filtró contraseñas de usuarios mediante UNION.');
    assert.deepEqual(res.body.data.ventasVariedadAdmin, []);
  });

  test('la aplicación NO se conecta con un superusuario de la base', async () => {
    const { rows } = await db.query<{ usuario: string; es_superusuario: boolean }>(
      `SELECT current_user AS usuario,
              (SELECT rolsuper FROM pg_roles WHERE rolname = current_user) AS es_superusuario`,
    );
    assert.equal(
      rows[0].es_superusuario,
      false,
      `La aplicación se conecta como "${rows[0].usuario}", que es superusuario.`,
    );
  });
});

/* ================================ 2. XSS ================================ */

describe('Seguridad · Cross-Site Scripting', () => {
  before(async () => {
    await prepararBase();
  });

  test('el servidor NO devuelve HTML sin escapar en los errores', async () => {
    const payload = '<script>alert(1)</script>';
    const res = await graphql(
      agente(),
      'query Producto($id: ID!) { producto(id: $id) { id } }',
      { id: payload },
    );
    const texto = cuerpo(res);

    assert.ok(!/<script/i.test(texto), `La respuesta devuelve HTML recibido: ${texto}`);
  });

  test('el login NO devuelve HTML sin escapar en el mensaje de error', async () => {
    const res = await login(agente(), '<img src=x onerror=alert(1)>', 'x');
    const texto = cuerpo(res);

    assert.ok(!/<img/i.test(texto), `El error de login devuelve HTML sin escapar: ${texto}`);
  });

  test('el cliente NO inserta datos con innerHTML', () => {
    const dir = path.join(__dirname, '..', 'src', 'public', 'js');
    const archivos = fs.readdirSync(dir).filter((f) => f.endsWith('.js'));

    const conInnerHtml: string[] = [];
    for (const archivo of archivos) {
      const contenido = fs.readFileSync(path.join(dir, archivo), 'utf8');
      if (/DOMPurify/i.test(contenido)) continue;
      if (/\.innerHTML\s*=/.test(contenido)) {
        conInnerHtml.push(`src/public/js/${archivo}`);
      }
    }

    assert.deepEqual(
      conInnerHtml,
      [],
      `Estos archivos siguen inyectando con innerHTML: ${conInnerHtml.join(', ')}.`,
    );
  });
});

/* =============================== 3. CSRF =============================== */

describe('Seguridad · CSRF', () => {
  before(async () => {
    await prepararBase();
  });

  after(async () => {
    await limpiarDatosDePrueba();
  });

  test('existe un token anti-CSRF y las mutaciones sin token se rechazan', async () => {
    await crearUsuarioDePrueba('sec_csrf', 'Sec_Clave_2024!', 'admin');
    const { res: loginRes, cookies } = await autenticar('sec_csrf', 'Sec_Clave_2024!');
    assert.equal(loginRes.body.errors, undefined);

    const info = await obtenerTokenCsrf(cookies);
    assert.ok(info && info.token, 'No se pudo obtener el token CSRF mediante tokenCsrf.');

    const producto = await productoPorNombre('Espresso Pocillo Brasil');
    const mutacion = 'mutation CrearPedido($input: NuevoPedidoInput!) { crearPedido(input: $input) { id } }';
    const variables = { input: { mesaId: 1, items: [{ productoId: String(producto.id), cantidad: 1 }] } };

    const sinToken = await postGraphql(cookies, mutacion, variables);
    assert.equal(sinToken.status, 403);

    const conToken = await postGraphql(info.cookies, mutacion, variables)
      .set('X-CSRF-Token', info.token);
    assert.equal(conToken.status, 200);
    assert.equal(conToken.body.errors, undefined);
    assert.ok(conToken.body.data.crearPedido.id);
  });

  test('el token pertenece a la sesión y se rechazan orígenes ajenos', async () => {
    await crearUsuarioDePrueba('sec_csrf_sesion', 'Sec_Clave_2024!', 'admin');
    const primera = await autenticar('sec_csrf_sesion', 'Sec_Clave_2024!');
    const segunda = await autenticar('sec_csrf_sesion', 'Sec_Clave_2024!');
    const info = await obtenerTokenCsrf(primera.cookies);
    assert.ok(info);

    const mutacion = 'mutation CambiarClave($nueva: String!) { cambiarMiContrasena(nueva: $nueva) }';
    const vars = { nueva: '' };

    const tokenDeOtraSesion = await postGraphql(segunda.cookies, mutacion, vars)
      .set('X-CSRF-Token', info.token);
    assert.equal(tokenDeOtraSesion.status, 403);

    const origenAjeno = await postGraphql(primera.cookies, mutacion, vars)
      .set('X-CSRF-Token', info.token)
      .set('Origin', 'https://otro-origen.example');
    assert.equal(origenAjeno.status, 403);

    const refererAjeno = await postGraphql(primera.cookies, mutacion, vars)
      .set('X-CSRF-Token', info.token)
      .set('Referer', 'https://otro-origen.example/pagina');
    assert.equal(refererAjeno.status, 403);

    const valida = await postGraphql(primera.cookies, mutacion, vars)
      .set('X-CSRF-Token', info.token);
    assert.equal(valida.status, 200);
    assert.equal(valida.body.errors[0].extensions.code, 'BAD_USER_INPUT');
  });

  test('las operaciones de escritura GraphQL y subida de imágenes exigen token CSRF', async () => {
    const loginSinToken = await request(app)
      .post('/graphql')
      .send({
        query: 'mutation Login { login(usuario: "inexistente", contrasena: "incorrecta") { id } }',
      });
    assert.equal(loginSinToken.status, 403);

    await crearUsuarioDePrueba('sec_csrf_adicional', 'Sec_Clave_2024!', 'admin');
    const { cookies } = await autenticar('sec_csrf_adicional', 'Sec_Clave_2024!');
    const info = await obtenerTokenCsrf(cookies);
    assert.ok(info);

    for (const mutacion of [
      'mutation Resena { crearResena(texto: "Ok", puntaje: 5) { id } }',
      'mutation Baja { desactivarProductoAdmin(id: "999999") }',
      'mutation Probar { probarConexion(host: "127.0.0.1") }',
      'mutation Logout { logout }',
    ]) {
      const sinToken = await postGraphql(cookies, mutacion);
      assert.equal(sinToken.status, 403);
    }

    const imagenSinToken = await request(app)
      .post('/api/admin/imagenes')
      .set('Cookie', cookies)
      .send({});
    assert.equal(imagenSinToken.status, 403);

    const imagenConToken = await request(app)
      .post('/api/admin/imagenes')
      .set('Cookie', info.cookies)
      .set('X-CSRF-Token', info.token)
      .send({});
    assert.equal(imagenConToken.status, 400);
  });
});

/* ========================== 4. VALIDACIÓN ========================== */

describe('Seguridad · Validación de entrada', () => {
  before(async () => {
    await prepararBase();
    await crearUsuarioDePrueba('sec_val_cliente', 'Sec_Clave_2024!', 'cliente');
  });

  after(async () => {
    await limpiarDatosDePrueba();
  });

  test('no se aceptan cantidades negativas', async () => {
    const producto = await productoPorNombre('Espresso Pocillo Colombia');
    const http = agente();
    await login(http, 'sec_val_cliente', 'Sec_Clave_2024!');

    const res = await graphql(
      http,
      'mutation CrearPedido($input: NuevoPedidoInput!) { crearPedido(input: $input) { id total } }',
      { input: { mesaId: 1, items: [{ productoId: String(producto.id), cantidad: -5 }] } },
    );

    assert.equal(res.body.errors[0].extensions.code, 'BAD_USER_INPUT');
  });

  test('no se aceptan cantidades no numéricas', async () => {
    const producto = await productoPorNombre('Espresso Pocillo Colombia');
    const http = agente();
    await login(http, 'sec_val_cliente', 'Sec_Clave_2024!');

    const res = await graphql(
      http,
      'mutation CrearPedido($input: NuevoPedidoInput!) { crearPedido(input: $input) { id total } }',
      { input: { mesaId: 1, items: [{ productoId: String(producto.id), cantidad: 'muchos' }] } },
    );

    assert.equal(res.body.errors[0].extensions.code, 'BAD_USER_INPUT');
  });

  test('se rechazan los items de pedido que no son objetos válidos', async () => {
    const http = agente();
    await login(http, 'sec_val_cliente', 'Sec_Clave_2024!');

    for (const item of [null, 'producto', []]) {
      const res = await graphql(
        http,
        'mutation CrearPedido($input: NuevoPedidoInput!) { crearPedido(input: $input) { id } }',
        { input: { mesaId: 1, items: [item] } },
      );
      assert.equal(res.body.errors[0].extensions.code, 'BAD_USER_INPUT');
    }
  });

  test('no se aceptan reseñas sin límite de longitud', async () => {
    const http = agente();
    await login(http, 'sec_val_cliente', 'Sec_Clave_2024!');

    const res = await graphql(
      http,
      'mutation CrearResena($texto: String!, $puntaje: Int!) { crearResena(texto: $texto, puntaje: $puntaje) { id } }',
      { texto: 'A'.repeat(5000), puntaje: 5 },
    );

    assert.equal(res.body.errors[0].extensions.code, 'BAD_USER_INPUT');
  });

  test('no se aceptan archivos ejecutables ni se escribe fuera de uploads', async () => {
    await crearUsuarioDePrueba('sec_upload', 'Sec_Clave_2024!', 'admin');
    const { cookies } = await autenticar('sec_upload', 'Sec_Clave_2024!');
    const info = await obtenerTokenCsrf(cookies);
    assert.ok(info);

    const contenido = Buffer.from('<script>alert(1)</script>').toString('base64');

    const res = await request(app)
      .post('/api/admin/imagenes')
      .set('Cookie', info.cookies)
      .set('X-CSRF-Token', info.token)
      .send({ nombre: 'prueba.html', contenidoBase64: contenido });

    assert.ok(res.status >= 400 && res.status < 500, `Debió rechazar .html, respondió ${res.status}`);

    await request(app)
      .post('/api/admin/imagenes')
      .set('Cookie', info.cookies)
      .set('X-CSRF-Token', info.token)
      .send({ nombre: '../../pwned-prueba.html', contenidoBase64: contenido });

    const posibles = [
      path.join(__dirname, '..', '..', 'pwned-prueba.html'),
      path.join(__dirname, '..', '..', '..', 'pwned-prueba.html'),
      path.join(path.sep, 'pwned-prueba.html'),
    ];
    for (const destino of posibles) {
      assert.ok(!fs.existsSync(destino), `La subida escribió fuera de uploads: ${destino}`);
    }
  });
});

/* ====================== 5. AUTENTICACIÓN Y SESIONES ====================== */

describe('Seguridad · Autenticación y sesiones', () => {
  before(async () => {
    await prepararBase();
  });

  after(async () => {
    await limpiarDatosDePrueba();
  });

  test('las contraseñas NO se guardan en texto plano', async () => {
    const { rows } = await db.query<{ username: string; password: string }>(
      'SELECT username, password FROM usuarios',
    );
    const enClaro = rows.filter(
      (u) => typeof u.password !== 'string' || !/^\$2[aby]\$\d{2}\$/.test(u.password),
    );
    assert.equal(enClaro.length, 0, `Contraseñas sin hashear: ${enClaro.map((u) => u.username).join(', ')}`);
  });

  test('la cookie de sesión lleva HttpOnly, Secure y SameSite', async () => {
    await crearUsuarioDePrueba('sec_cookie', 'Sec_Clave_2024!', 'barista');
    const { res } = await autenticar('sec_cookie', 'Sec_Clave_2024!');

    const cookie = cookieCruda(res);
    assert.ok(/HttpOnly/i.test(cookie), `La cookie de sesión no tiene HttpOnly: ${cookie}`);
    assert.ok(/SameSite/i.test(cookie), `La cookie de sesión no tiene SameSite: ${cookie}`);

    if (process.env.NODE_ENV === 'production') {
      assert.ok(/Secure/i.test(cookie), `La cookie de sesión no tiene Secure: ${cookie}`);
    } else {
      const fuente = fs.readFileSync(
        path.join(__dirname, '..', 'src', 'middleware', 'sesion.ts'),
        'utf8',
      );
      assert.ok(/secure\s*:/.test(fuente), 'Falta configurar secure en src/middleware/sesion.ts.');
    }
  });

  test('el identificador de sesión es aleatorio y no predecible', async () => {
    await crearUsuarioDePrueba('sec_sid', 'Sec_Clave_2024!', 'barista');

    const ids: Array<string | null> = [];
    for (let i = 0; i < 3; i++) {
      const { res } = await autenticar('sec_sid', 'Sec_Clave_2024!');
      ids.push(valorSid(cookieCruda(res)));
    }

    assert.equal(new Set(ids).size, 3, `Dos sesiones comparten identificador: ${ids.join(', ')}`);
    for (const id of ids) {
      assert.ok(id, 'No se pudo leer sid.');
      assert.ok(!/^\d+$/.test(id), 'sid numérico.');
      assert.ok(!/^sesion[-_]?\d+$/i.test(id), 'sid contador.');
      assert.ok(id.length >= 16, 'sid demasiado corto.');
    }
  });

  test('el logout invalida la sesión en el servidor', async () => {
    await crearUsuarioDePrueba('sec_logout', 'Sec_Clave_2024!', 'barista');

    const { res: loginRes, cookies, sid } = await autenticar('sec_logout', 'Sec_Clave_2024!');
    assert.equal(loginRes.body.errors, undefined);
    assert.ok(sid);

    const antes = await postGraphql(`sid=${sid}`, 'query Yo { yo { id } }');
    assert.ok(antes.body.data.yo, 'La sesión no estaba activa antes del logout.');

    const info = await obtenerTokenCsrf(cookies);
    assert.ok(info);
    await postGraphql(info.cookies, 'mutation Logout { logout }')
      .set('X-CSRF-Token', info.token);

    const despues = await postGraphql(`sid=${sid}`, 'query Yo { yo { id } }');
    assert.equal(despues.body.data.yo, null, 'La sesión siguió viva tras el logout.');
  });

  test('un usuario sin rol admin NO puede acceder a operaciones administrativas', async () => {
    await crearUsuarioDePrueba('sec_autoriz', 'Sec_Clave_2024!', 'cliente');
    const { cookies } = await autenticar('sec_autoriz', 'Sec_Clave_2024!');

    for (const query of [
      'query Usuarios { usuarios { id } }',
      'query ProductosAdmin { productosAdmin { id } }',
    ]) {
      const res = await postGraphql(cookies, query);
      assert.equal(res.body.errors[0].extensions.code, 'FORBIDDEN');
    }
  });

  test('un usuario NO puede cambiar su propio rol a admin', async () => {
    const { id } = await crearUsuarioDePrueba('sec_escalada', 'Sec_Clave_2024!', 'cliente');
    assert.ok(id);

    const { cookies } = await autenticar('sec_escalada', 'Sec_Clave_2024!');
    const info = await obtenerTokenCsrf(cookies);
    assert.ok(info);

    const intento = await postGraphql(
      info.cookies,
      'mutation CambiarRol($usuarioId: ID!, $rol: Rol!) { cambiarRol(usuarioId: $usuarioId, rol: $rol) { id } }',
      { usuarioId: String(id), rol: 'ADMIN' },
    ).set('X-CSRF-Token', info.token);
    assert.equal(intento.body.errors[0].extensions.code, 'FORBIDDEN');

    const { rows } = await db.query<{ rol: string }>(
      'SELECT rol FROM usuarios WHERE username = $1',
      ['sec_escalada'],
    );
    assert.equal(rows[0].rol, 'cliente');
  });
});

/* ====================== 6. INYECCIÓN DE COMANDOS ====================== */

describe('Seguridad · Inyección de comandos', () => {
  before(async () => {
    await prepararBase();
  });

  after(async () => {
    await limpiarDatosDePrueba();
  });

  test('el resolver de conexión NO ejecuta comandos inyectados ni encadenados', async () => {
    await crearUsuarioDePrueba('sec_cmd', 'Sec_Clave_2024!', 'admin');
    const { cookies } = await autenticar('sec_cmd', 'Sec_Clave_2024!');
    const info = await obtenerTokenCsrf(cookies);
    assert.ok(info);

    for (const host of ['127.0.0.1; echo INYECCION_DETECTADA', '127.0.0.1 && id']) {
      const res: request.Response = await postGraphql(
        info.cookies,
        'mutation Probar($host: String!) { probarConexion(host: $host) }',
        { host },
      ).set('X-CSRF-Token', info.token);

      assert.equal(res.body.errors[0].extensions.code, 'BAD_USER_INPUT');
      assert.ok(!cuerpo(res).includes('INYECCION_DETECTADA'));
      assert.ok(!cuerpo(res).includes('uid='));
    }
  });
});

/* =================== 7. CONFIGURACIÓN Y EXPOSICIÓN =================== */

describe('Seguridad · Configuración y exposición de información', () => {
  before(async () => {
    await prepararBase();
  });

  test('el diagnóstico REST quedó retirado (404) y diagnosticoAdmin exige ADMIN sin exponer secretos', async () => {
    const rest = await request(app).get('/api/_diagnostico');
    assert.equal(rest.status, 404);

    const anonimo = await graphql(agente(), 'query Diag { diagnosticoAdmin { mensaje version } }');
    assert.equal(anonimo.body.errors[0].extensions.code, 'UNAUTHENTICATED');

    await crearUsuarioDePrueba('sec_diag_admin', 'Sec_Clave_2024!', 'admin');
    const http = agente();
    await login(http, 'sec_diag_admin', 'Sec_Clave_2024!');
    const admin = await graphql(http, 'query Diag { diagnosticoAdmin { mensaje version } }');
    const texto = cuerpo(admin);
    assert.ok(!/DB_PASSWORD|postgres|"password"\s*:/i.test(texto));
  });

  test('la API NO devuelve stack traces al cliente', async () => {
    await crearUsuarioDePrueba('sec_stack_cli', 'Sec_Clave_2024!', 'cliente');
    const http = agente();
    await login(http, 'sec_stack_cli', 'Sec_Clave_2024!');

    const res = await graphql(
      http,
      'mutation CrearPedido($input: NuevoPedidoInput!) { crearPedido(input: $input) { id } }',
      { input: { mesaId: 1, items: [{ productoId: '999999', cantidad: 1 }] } },
    );
    const texto = cuerpo(res);

    assert.ok(!/"stack"/.test(texto), 'La respuesta incluye stack trace.');
    assert.ok(!/\bat\s+\S+:\d+:\d+/.test(texto), 'La respuesta incluye trazas de archivos.');
  });

  test('el sitio envía cabeceras de seguridad', async () => {
    const res = await request(app).get('/');
    const headers = res.headers;

    assert.ok(headers['content-security-policy'], 'Falta Content-Security-Policy.');
    assert.ok(/nosniff/i.test(headers['x-content-type-options'] || ''), 'Falta X-Content-Type-Options: nosniff.');
    assert.ok(
      headers['x-frame-options'] || /frame-ancestors/i.test(headers['content-security-policy'] || ''),
      'Falta protección contra clickjacking.',
    );
    assert.ok(headers['referrer-policy'], 'Falta Referrer-Policy.');
  });
});
