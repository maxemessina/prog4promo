import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { buildSchema, parse, validate } from 'graphql';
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

const input = {
  nombre: 'Producto de prueba',
  tipo: 'EXPRESO',
  variedad: 'Brasil',
  tamanio: 'Mediano',
  gramosCafe: 20,
  precioBase: '2500.00',
  precioPorGramo: '10.00',
  descripcion: 'Descripción de prueba',
};

const operaciones = [
  ['productosAdmin', 'query Productos { productosAdmin { id } }', undefined, false],
  ['resumenVentasAdmin', 'query Resumen { resumenVentasAdmin { pedidos } }', undefined, false],
  ['ventasVariedadAdmin', 'query Ventas($variedad: String!) { ventasVariedadAdmin(variedad: $variedad) { productoId } }', { variedad: 'Brasil' }, false],
  ['crearProductoAdmin', 'mutation Crear($input: DatosProductoAdminInput!) { crearProductoAdmin(input: $input) { id } }', { input }, true],
  ['actualizarProductoAdmin', 'mutation Actualizar($id: ID!, $input: DatosProductoAdminInput!) { actualizarProductoAdmin(id: $id, input: $input) { id } }', { id: '1', input }, true],
  ['desactivarProductoAdmin', 'mutation Desactivar($id: ID!) { desactivarProductoAdmin(id: $id) }', { id: '1' }, true],
] as const;

function sesion(rol: Rol) {
  const id = randomBytes(32).toString('hex');
  const token = randomBytes(32).toString('hex');
  const ahora = Date.now();
  sesiones.set(id, {
    usuario: { id: 1, username: 'usuario-prueba', rol, nombre: null },
    creadaEn: ahora,
    expiraEn: ahora + 60_000,
    csrfToken: token,
  });
  return { id, token };
}

describe('TFGCO-17 CA-1: autorizacion de productos y reportes', () => {
  beforeEach(() => {
    sesiones.clear();
    vi.clearAllMocks();
  });
  afterEach(() => sesiones.clear());

  describe.each(operaciones)('%s', (_nombre, query, variables, esMutacion) => {
    it.each([
      ['anonimo', null, 'UNAUTHENTICATED'],
      ['cliente', 'cliente', 'FORBIDDEN'],
      ['mozo', 'mozo', 'FORBIDDEN'],
      ['barista', 'barista', 'FORBIDDEN'],
    ] as const)('rechaza a %s sin consultar la base', async (_nombreRol, rol, codigo) => {
      const agente = request.agent(app);
      const actual = rol === null ? null : sesion(rol);
      const token = actual?.token ?? (await agente.post('/graphql').send({ query: 'query TokenCsrf { tokenCsrf }' })).body.data.tokenCsrf;
      expect(token).toEqual(expect.any(String));
      const solicitud = agente.post('/graphql');
      if (actual) solicitud.set('Cookie', `sid=${actual.id}`);
      if (esMutacion) solicitud.set('X-CSRF-Token', token);
      const respuesta = await solicitud.send({ query, variables });
      expect(respuesta.body.errors[0].extensions.code).toBe(codigo);
      expect(respuesta.body.data).toBeNull();
      expect(db.query).not.toHaveBeenCalled();
    });
  });
});

describe('TFGCO-17 CA-2: validacion de entradas administrativas', () => {
  beforeEach(() => {
    sesiones.clear();
    vi.clearAllMocks();
  });
  afterEach(() => sesiones.clear());

  it.each([
    ['nombre vacio', { ...input, nombre: '  ' }],
    ['gramos negativos', { ...input, gramosCafe: -1 }],
    ['precio negativo', { ...input, precioBase: '-0.01' }],
    ['demasiados decimales', { ...input, precioPorGramo: '1.001' }],
    ['precio fuera de NUMERIC(10,2)', { ...input, precioBase: '100000000.00' }],
  ])('rechaza %s antes de escribir', async (_caso, producto) => {
    const actual = sesion('admin');
    const respuesta = await request(app).post('/graphql')
      .set('Cookie', `sid=${actual.id}`)
      .set('X-CSRF-Token', actual.token)
      .send({
        query: 'mutation Crear($input: DatosProductoAdminInput!) { crearProductoAdmin(input: $input) { id } }',
        variables: { input: producto },
      });
    expect(respuesta.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
    expect(respuesta.body.errors[0].path).toEqual(['crearProductoAdmin']);
    expect(db.query).not.toHaveBeenCalled();
  });

  it.each(['0', '-1', '2147483648'])('rechaza el id %s antes de escribir', async (id) => {
    const actual = sesion('admin');
    const respuesta = await request(app).post('/graphql')
      .set('Cookie', `sid=${actual.id}`)
      .set('X-CSRF-Token', actual.token)
      .send({
        query: 'mutation Desactivar($id: ID!) { desactivarProductoAdmin(id: $id) }',
        variables: { id },
      });
    expect(respuesta.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
    expect(respuesta.body.errors[0].path).toEqual(['desactivarProductoAdmin']);
    expect(db.query).not.toHaveBeenCalled();
  });

  it.each([0, 101])('rechaza el limite %s antes de consultar', async (limit) => {
    const actual = sesion('admin');
    const query = 'query Productos($limit: Int!) { productosAdmin(limit: $limit) { id } }';
    const schema = buildSchema(readFileSync(path.join(process.cwd(), 'src', 'graphql', 'schema.graphql'), 'utf8'));
    expect(validate(schema, parse(query))).toEqual([]);
    const respuesta = await request(app).post('/graphql')
      .set('Cookie', `sid=${actual.id}`)
      .send({ query, variables: { limit } });
    expect(respuesta.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
    expect(db.query).not.toHaveBeenCalled();
  });
});
