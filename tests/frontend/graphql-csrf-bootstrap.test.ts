import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

type Opciones = { body?: string; headers?: Record<string, string> };
type Respuesta = { ok: boolean; status: number; json: () => Promise<object> };
type Consultar = (operacion: string, variables?: Record<string, unknown>) => Promise<unknown>;

function cargarCliente(fetch: (url: string, opciones?: Opciones) => Promise<Respuesta>): Consultar {
  const codigo = readFileSync(path.resolve(process.cwd(), 'src/public/js/graphql.js'), 'utf8');
  const ventana: { consultar?: Consultar } = {};
  vm.runInNewContext(codigo, { window: ventana, fetch, Headers, Promise });
  expect(ventana.consultar).toBeTypeOf('function');
  return ventana.consultar!;
}

function respuesta(datos: object, status = 200): Respuesta {
  return { ok: status < 400, status, json: async () => datos };
}

describe('Cliente GraphQL: bootstrap CSRF', () => {
  it('CA-14: propaga un error de bootstrap sin enviar la mutacion y permite reintentar', async () => {
    let intentos = 0;
    let mutaciones = 0;
    const fetch = vi.fn(async (url: string, opciones?: Opciones) => {
      if (url !== '/graphql') return respuesta({ token: 'token-legacy' });
      const cuerpo = JSON.parse(opciones?.body ?? '{}');
      if (cuerpo.query.includes('tokenCsrf')) {
        intentos++;
        return intentos === 1
          ? respuesta({ errors: [{ message: 'No se pudo obtener el token.' }] })
          : respuesta({ data: { tokenCsrf: 'token-nuevo' } });
      }
      mutaciones++;
      expect(new Headers(opciones?.headers).get('X-CSRF-Token')).toBe('token-nuevo');
      return respuesta({ data: { logout: true } });
    });
    const consultar = cargarCliente(fetch);

    await expect(consultar('mutation Logout { logout }')).rejects.toThrow();
    expect(mutaciones).toBe(0);
    await expect(consultar('mutation Logout { logout }')).resolves.toEqual({ logout: true });
    expect(intentos).toBe(2);
    expect(mutaciones).toBe(1);
  });

  it('CA-14: no envia una mutacion concurrente con el token anterior al login', async () => {
    let tokenActual = 'token-anonimo';
    let liberarLogin: () => void = () => { throw new Error('Login no iniciado'); };
    let avisarLogin: () => void = () => { throw new Error('Espera no preparada'); };
    const loginIniciado = new Promise<void>((resolve) => { avisarLogin = resolve; });
    const esperaLogin = new Promise<void>((resolve) => { liberarLogin = resolve; });
    const tokensEnviados: string[] = [];

    const fetch = vi.fn(async (url: string, opciones?: Opciones) => {
      if (url !== '/graphql') return respuesta({ token: tokenActual });
      const cuerpo = JSON.parse(opciones?.body ?? '{}');
      if (cuerpo.query.includes('tokenCsrf')) return respuesta({ data: { tokenCsrf: tokenActual } });
      const token = new Headers(opciones?.headers).get('X-CSRF-Token') ?? '';
      if (cuerpo.query.includes('login(')) {
        expect(token).toBe('token-anonimo');
        tokenActual = 'token-sesion';
        avisarLogin();
        await esperaLogin;
        return respuesta({ data: { login: { id: '1' } } });
      }
      tokensEnviados.push(token);
      return token === tokenActual
        ? respuesta({ data: { logout: true } })
        : respuesta({ errors: [{ message: 'Token invalido.' }] }, 403);
    });
    const consultar = cargarCliente(fetch);

    const inicio = consultar('mutation Login { login(usuario: "u", contrasena: "p") { id } }');
    await loginIniciado;
    const operacion = consultar('mutation Logout { logout }');
    await Promise.resolve();
    liberarLogin();
    const resultados = await Promise.allSettled([inicio, operacion]);

    expect(resultados[0].status).toBe('fulfilled');
    expect(tokensEnviados).not.toContain('token-anonimo');
    if (resultados[1].status === 'fulfilled') {
      expect(tokensEnviados).toEqual(['token-sesion']);
    } else {
      expect(tokensEnviados).toEqual([]);
      expect(String(resultados[1].reason)).not.toContain('token-anonimo');
      expect(String(resultados[1].reason)).not.toContain('token-sesion');
    }
  });

  it('CA-14: la subida concurrente espera el cambio de sesion antes de obtener su token', async () => {
    let tokenActual = 'token-anonimo';
    let liberarLogin: () => void = () => { throw new Error('Login no iniciado'); };
    let avisarLogin: () => void = () => { throw new Error('Espera no preparada'); };
    const loginIniciado = new Promise<void>((resolver) => { avisarLogin = resolver; });
    const esperaLogin = new Promise<void>((resolver) => { liberarLogin = resolver; });
    const tokensSubida: string[] = [];
    const fetch = vi.fn(async (_url: string, opciones?: Opciones) => {
      const cuerpo = JSON.parse(opciones?.body ?? '{}');
      if (cuerpo.query.includes('tokenCsrf')) return respuesta({ data: { tokenCsrf: tokenActual } });
      expect(new Headers(opciones?.headers).get('X-CSRF-Token')).toBe('token-anonimo');
      tokenActual = 'token-sesion';
      avisarLogin();
      await esperaLogin;
      return respuesta({ data: { login: { id: '1' } } });
    });
    const ventana: {
      consultar?: Consultar;
      conTokenCsrf?: (accion: (token: string) => Promise<boolean>) => Promise<boolean>;
    } = {};
    const codigo = readFileSync(path.resolve(process.cwd(), 'src/public/js/graphql.js'), 'utf8');
    vm.runInNewContext(codigo, { window: ventana, fetch, Headers, Promise });
    expect(ventana.consultar).toBeTypeOf('function');
    expect(ventana.conTokenCsrf).toBeTypeOf('function');

    const inicio = ventana.consultar!('mutation Login { login(usuario: "u", contrasena: "p") { id } }');
    await loginIniciado;
    const subida = ventana.conTokenCsrf!(async (token) => {
      tokensSubida.push(token);
      return true;
    });
    await Promise.resolve();
    expect(tokensSubida).toEqual([]);
    liberarLogin();

    await expect(inicio).resolves.toEqual({ login: { id: '1' } });
    await expect(subida).resolves.toBe(true);
    expect(tokensSubida).toEqual(['token-sesion']);
  });
});
