import { after } from 'node:test';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import app from '../src/app';
import * as db from '../src/db';
import { inicializarBase } from '../src/inicializar';
import type { Rol } from '../src/tipos';

export { app };

/** Agente de supertest (conserva las cookies entre peticiones). */
export type Agente = ReturnType<typeof request.agent>;

/** Cuerpo JSON de una petición. */
type Cuerpo = Record<string, unknown>;

export interface ProductoCatalogoTest {
  id: number;
  nombre: string;
  tipo: string;
  variedad: string | null;
  precio: number;
}

// El pool de PostgreSQL mantiene clientes abiertos: sin cerrarlos, el proceso
// de test queda esperando y la corrida tarda minutos. Se cierra al terminar.
after(async () => {
  await db.pool.end();
});

/** Prepara la base de datos (crea las tablas y carga los datos iniciales). */
export async function prepararBase(): Promise<void> {
  await inicializarBase();
}

/** Agente que conserva la cookie de sesión entre peticiones. */
export function agente(): Agente {
  return request.agent(app);
}

/** Obtiene el token anti-CSRF mediante el bootstrap GraphQL `tokenCsrf`. */
export async function tokenCsrf(agenteHttp: Agente): Promise<string | null> {
  const res = await agenteHttp
    .post('/graphql')
    .send({ query: 'query TokenCsrf { tokenCsrf }' });
  const token = res.body?.data?.tokenCsrf;
  return typeof token === 'string' && token.length > 0 ? token : null;
}

/** Ejecuta una operación contra POST /graphql, adjuntando CSRF en mutaciones. */
export async function graphql(
  agenteHttp: Agente,
  query: string,
  variables: Record<string, unknown> = {},
  opciones: { conCsrf?: boolean } = {},
) {
  const esMutacion = /^\s*mutation\b/.test(query);
  const usarCsrf = opciones.conCsrf ?? esMutacion;
  const peticion = agenteHttp.post('/graphql');
  if (usarCsrf) {
    const token = await tokenCsrf(agenteHttp);
    if (token) peticion.set('X-CSRF-Token', token);
  }
  return peticion.send({ query, variables });
}

/** POST con token anti-CSRF si existe (conservado para subida REST de imágenes). */
export async function postConToken(agenteHttp: Agente, url: string, cuerpo?: Cuerpo) {
  const token = await tokenCsrf(agenteHttp);
  const peticion = agenteHttp.post(url);
  if (token) peticion.set('X-CSRF-Token', token);
  return peticion.send(cuerpo || {});
}

/** Inicia sesión por GraphQL con un usuario de prueba. */
export async function login(agenteHttp: Agente, username: string, password: string) {
  return graphql(
    agenteHttp,
    `mutation Login($usuario: String!, $contrasena: String!) {
      login(usuario: $usuario, contrasena: $contrasena) {
        id
        usuario
        rol
      }
    }`,
    { usuario: username, contrasena: password },
  );
}

/**
 * Busca un producto del catálogo por nombre vía GraphQL y devuelve su id y precio.
 */
export async function productoPorNombre(nombre: string): Promise<ProductoCatalogoTest> {
  const res = await graphql(
    agente(),
    `query ProductosCatalogo {
      productos(limit: 100) {
        id
        nombre
        tipo
        precio
        variedad { nombre }
      }
    }`,
  );
  const productos = (res.body?.data?.productos ?? []) as Array<{
    id: string;
    nombre: string;
    tipo: string;
    precio: number;
    variedad: { nombre: string } | null;
  }>;
  const encontrado = productos.find((p) => p.nombre === nombre);
  if (!encontrado) throw new Error(`El producto "${nombre}" no está en el catálogo`);
  return {
    id: Number(encontrado.id),
    nombre: encontrado.nombre,
    tipo: encontrado.tipo,
    variedad: encontrado.variedad?.nombre ?? null,
    precio: encontrado.precio,
  };
}

/** Crea un usuario de prueba con una contraseña conocida y verifica su login. */
export async function crearUsuarioDePrueba(username: string, password: string, rol: Rol = 'barista') {
  const { rows: muestra } = await db.query(
    "SELECT password FROM usuarios WHERE password LIKE '$2%' LIMIT 1",
  );
  const usaHash = muestra.length > 0;

  let valor = password;
  if (usaHash) {
    valor = await bcrypt.hash(password, 12);
  }

  await db.query(
    `INSERT INTO usuarios (username, password, rol, nombre)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (username) DO UPDATE SET password = EXCLUDED.password, rol = EXCLUDED.rol`,
    [username, valor, rol, 'Usuario de prueba'],
  );

  const res = await login(agente(), username, password);
  const { rows } = await db.query<{ id: number }>('SELECT id FROM usuarios WHERE username = $1', [username]);

  const id: number | null = rows[0] ? rows[0].id : null;
  return { res, id, hash: usaHash };
}

/** Elimina un usuario de prueba de la base. */
export async function borrarUsuarioDePrueba(username: string): Promise<void> {
  await db.query('DELETE FROM usuarios WHERE username = $1', [username]);
}

/** Devuelve la cabecera Set-Cookie cruda de una respuesta. */
export function cookieCruda(res: request.Response): string {
  const setCookie = res.headers['set-cookie'] as unknown as string[] | undefined;
  if (!setCookie || !setCookie.length) return '';
  return setCookie[0];
}

export const MARCA_PRUEBA = '__seguridad__';

/** Borra los datos creados por las suites de seguridad. */
export async function limpiarDatosDePrueba(): Promise<void> {
  await db.query('DELETE FROM pedidos WHERE cliente = $1', [MARCA_PRUEBA]);
  await db.query('DELETE FROM comentarios WHERE autor = $1', [MARCA_PRUEBA]);
  await db.query("DELETE FROM usuarios WHERE username LIKE 'sec\\_%'");
}
