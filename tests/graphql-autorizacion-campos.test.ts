import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { ejecutarConsulta } = vi.hoisted(() => ({
  ejecutarConsulta: vi.fn(async () => ({
    rows: [{
      solicitud_id: 1,
      id: 42,
      mesa_id: 1,
      estado: 'abierto',
      total: 100,
      creado_en: new Date('2026-01-01T00:00:00Z'),
      item_id: null,
      producto_id: null,
    }],
  })),
}));

vi.mock('../src/db', () => ({
  pool: { query: ejecutarConsulta },
  query: vi.fn(),
}));

vi.mock('../src/graphql/resolvers/query', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/graphql/resolvers/query')>();
  return {
    ...original,
    queryResolvers: {
      ...original.queryResolvers,
      pedido: vi.fn(() => ({ mesa: { id: '1', numero: 1 } })),
    },
  };
});

import app from '../src/app';
import { sesiones } from '../src/middleware/sesion';
import type { Rol } from '../src/tipos';

const consulta = {
  query: 'query MesaPrivada { pedido(id: "1") { mesa { pedidos { id } } } }',
};

function crearCookie(rol: Rol, usuarioId = 1): string {
  const id = randomBytes(32).toString('hex');
  const ahora = Date.now();
  sesiones.set(id, {
    usuario: { id: usuarioId, username: `usuario-${usuarioId}`, nombre: null, rol },
    creadaEn: ahora,
    expiraEn: ahora + 60_000,
    csrfToken: randomBytes(32).toString('hex'),
  });
  return `sid=${id}`;
}

describe('TFGCO-8 CA-3: autorización del campo anidado Mesa.pedidos', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    sesiones.clear();
  });

  it.each([
    ['anónimo', null, 'UNAUTHENTICATED'],
    ['cliente', 'cliente', 'FORBIDDEN'],
  ] as const)('rechaza a %s antes de consultar el loader', async (_nombre, rol, codigo) => {
    const peticion = request(app).post('/graphql');
    if (rol) peticion.set('Cookie', crearCookie(rol));
    const respuesta = await peticion.send(consulta);

    expect(respuesta.body.data.pedido.mesa).toBeNull();
    expect(respuesta.body.errors[0].extensions.code).toBe(codigo);
    expect(ejecutarConsulta).not.toHaveBeenCalled();
  });

  it.each(['mozo', 'barista', 'admin'] as const)(
    'permite la relación al rol %s',
    async (rol) => {
      const respuesta = await request(app).post('/graphql')
        .set('Cookie', crearCookie(rol))
        .send(consulta);

      expect(respuesta.body.errors).toBeUndefined();
      expect(respuesta.body.data.pedido.mesa.pedidos).toEqual([{ id: '42' }]);
      expect(ejecutarConsulta).toHaveBeenCalledOnce();
    },
  );

  it('no comparte el caché entre usuarios y no lo expone a un anónimo', async () => {
    const primera = await request(app).post('/graphql')
      .set('Cookie', crearCookie('barista', 1)).send(consulta);
    const segunda = await request(app).post('/graphql')
      .set('Cookie', crearCookie('mozo', 2)).send(consulta);
    const anonima = await request(app).post('/graphql').send(consulta);

    expect(primera.body.data.pedido.mesa.pedidos).toEqual([{ id: '42' }]);
    expect(segunda.body.data.pedido.mesa.pedidos).toEqual([{ id: '42' }]);
    expect(ejecutarConsulta).toHaveBeenCalledTimes(2);
    expect(anonima.body.data.pedido.mesa).toBeNull();
    expect(anonima.body.errors[0].extensions.code).toBe('UNAUTHENTICATED');
  });
});
