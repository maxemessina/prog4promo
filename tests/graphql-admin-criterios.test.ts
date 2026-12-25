import { request, response } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/services/usuarios.service', async (importOriginal) => ({
  ...await importOriginal<typeof import('../src/services/usuarios.service')>(),
  listar: vi.fn(),
  cambiarRol: vi.fn(),
}));
vi.mock('../src/services/reportes.service', async (importOriginal) => ({
  ...await importOriginal<typeof import('../src/services/reportes.service')>(),
  reportePorOrigen: vi.fn(),
}));
vi.mock('../src/services/conexion.service', async (importOriginal) => ({
  ...await importOriginal<typeof import('../src/services/conexion.service')>(),
  probarConexion: vi.fn(),
}));

import { server } from '../src/graphql/endpoint';
import { crearLoaders } from '../src/graphql/loaders';
import type { ContextoGraphql } from '../src/graphql/contexto';
import type { Rol } from '../src/tipos';
import * as usuarios from '../src/services/usuarios.service';
import * as reportes from '../src/services/reportes.service';
import * as conexion from '../src/services/conexion.service';

function contexto(rol: Rol | null): ContextoGraphql {
  return {
    req: request,
    res: response,
    sesion: rol === null ? null : {
      usuario: { id: 1, username: 'admin_prueba', nombre: 'Prueba', rol },
      creadaEn: 0,
      expiraEn: null,
      csrfToken: 'token-de-prueba',
    },
    loaders: crearLoaders(),
    validarCsrf: () => undefined,
  };
}

async function ejecutar(query: string, rol: Rol | null, variables?: Record<string, unknown>) {
  const resultado = await server.executeOperation(
    { query, variables },
    { contextValue: contexto(rol) },
  );
  if (resultado.body.kind !== 'single') throw new Error('Se esperaba una respuesta única');
  return resultado.body.singleResult;
}

const operaciones = [
  ['usuarios', 'query { usuarios { id usuario rol } }'],
  ['reporte', 'query { reportePorOrigen { origen unidades facturado } }'],
  ['cambiar rol', 'mutation { cambiarRol(usuarioId: "2", rol: BARISTA) { id } }'],
  ['probar conexion', 'mutation { probarConexion(host: "localhost") }'],
] as const;

describe('TFGCO-7: criterios administrativos con executeOperation', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it.each(operaciones)('CA-1: %s requiere sesión', async (_nombre, query) => {
    const resultado = await ejecutar(query, null);
    expect(resultado.errors?.[0]?.extensions?.code).toBe('UNAUTHENTICATED');
    expect(usuarios.listar).not.toHaveBeenCalled();
    expect(usuarios.cambiarRol).not.toHaveBeenCalled();
    expect(reportes.reportePorOrigen).not.toHaveBeenCalled();
    expect(conexion.probarConexion).not.toHaveBeenCalled();
  });

  it.each(operaciones.flatMap(([nombre, query]) =>
    (['cliente', 'barista', 'mozo'] as const).map((rol) => [nombre, rol, query] as const),
  ))('CA-1: %s rechaza al rol %s', async (_nombre, rol, query) => {
    const resultado = await ejecutar(query, rol);
    expect(resultado.errors?.[0]?.extensions?.code).toBe('FORBIDDEN');
    expect(usuarios.listar).not.toHaveBeenCalled();
    expect(usuarios.cambiarRol).not.toHaveBeenCalled();
    expect(reportes.reportePorOrigen).not.toHaveBeenCalled();
    expect(conexion.probarConexion).not.toHaveBeenCalled();
  });

  it('CA-2: el administrador no puede cambiar su propio rol', async () => {
    const resultado = await ejecutar(
      'mutation { cambiarRol(usuarioId: "1", rol: CLIENTE) { id } }',
      'admin',
    );
    expect(resultado.errors?.[0]?.extensions?.code).toBe('FORBIDDEN');
    expect(usuarios.cambiarRol).not.toHaveBeenCalled();
  });

  it('CA-3: rechaza hosts fuera de la lista sin ejecutar el servicio', async () => {
    const resultado = await ejecutar(
      'mutation { probarConexion(host: "no-permitido.invalid") }',
      'admin',
    );
    expect(resultado.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT');
    expect(conexion.probarConexion).not.toHaveBeenCalled();
  });

  it('CA-3: permite un host autorizado', async () => {
    vi.mocked(conexion.probarConexion).mockResolvedValue({ comando: '', salida: '', error: null });
    const resultado = await ejecutar('mutation { probarConexion(host: "localhost") }', 'admin');
    expect(resultado.errors).toBeUndefined();
    expect(resultado.data?.probarConexion).toBe(true);
    expect(conexion.probarConexion).toHaveBeenCalledWith('localhost');
  });

  it('CA-4: devuelve el reporte del intervalo solicitado', async () => {
    vi.mocked(reportes.reportePorOrigen).mockResolvedValue([
      { origen: 'Brasil', unidades: 3, facturado: 1500 },
    ]);
    const resultado = await ejecutar(
      'query { reportePorOrigen(desde: "2024-02-29", hasta: "2024-03-01") { origen unidades facturado } }',
      'admin',
    );
    expect(resultado.errors).toBeUndefined();
    expect(resultado.data?.reportePorOrigen).toEqual([
      { origen: 'Brasil', unidades: 3, facturado: 1500 },
    ]);
    expect(reportes.reportePorOrigen).toHaveBeenCalledWith('2024-02-29', '2024-03-01', 20);
  });

  it.each([
    ['2023-02-29', '2023-03-01'],
    ['2024-13-01', '2024-12-01'],
    ['2024-02-02', '2024-02-01'],
  ])('CA-4: rechaza el intervalo inválido %s a %s', async (desde, hasta) => {
    const resultado = await ejecutar(
      'query($desde: String, $hasta: String) { reportePorOrigen(desde: $desde, hasta: $hasta) { origen } }',
      'admin',
      { desde, hasta },
    );
    expect(resultado.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT');
    expect(reportes.reportePorOrigen).not.toHaveBeenCalled();
  });

  it.each(['0', '-1', '2147483648', '9007199254740993'])(
    'CA-5: rechaza el ID de usuario inválido %s antes de consultar la base',
    async (usuarioId) => {
      const resultado = await ejecutar(
        'mutation($id: ID!) { cambiarRol(usuarioId: $id, rol: CLIENTE) { id } }',
        'admin',
        { id: usuarioId },
      );
      expect(resultado.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT');
      expect(usuarios.cambiarRol).not.toHaveBeenCalled();
    },
  );

  it('CA-5: un usuario inexistente devuelve NOT_FOUND', async () => {
    vi.mocked(usuarios.cambiarRol).mockResolvedValue(null);
    const resultado = await ejecutar(
      'mutation { cambiarRol(usuarioId: "2", rol: CLIENTE) { id } }',
      'admin',
    );
    expect(resultado.errors?.[0]?.extensions?.code).toBe('NOT_FOUND');
  });

  it('CA-5: un administrador puede consultar usuarios y cambiar el rol de otro', async () => {
    const otro = {
      id: 2, username: 'otro', nombre: 'Otro', password: 'hash-de-prueba',
      rol: 'cliente' as const, creado_en: new Date('2026-01-01T00:00:00Z'),
    };
    vi.mocked(usuarios.listar).mockResolvedValue([otro]);
    vi.mocked(usuarios.cambiarRol).mockResolvedValue({ ...otro, rol: 'barista' });
    const lista = await ejecutar('query { usuarios { id usuario rol } }', 'admin');
    const cambio = await ejecutar(
      'mutation { cambiarRol(usuarioId: "2", rol: BARISTA) { id usuario rol } }',
      'admin',
    );
    expect(lista.errors).toBeUndefined();
    expect(lista.data?.usuarios).toEqual([{ id: '2', usuario: 'otro', rol: 'CLIENTE' }]);
    expect(cambio.errors).toBeUndefined();
    expect(cambio.data?.cambiarRol).toEqual({ id: '2', usuario: 'otro', rol: 'BARISTA' });
    expect(usuarios.cambiarRol).toHaveBeenCalledWith(2, 'barista');
  });
});
