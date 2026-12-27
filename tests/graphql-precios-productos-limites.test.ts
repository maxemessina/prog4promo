import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/db', async (importOriginal) => ({
  ...await importOriginal<typeof import('../src/db')>(),
  query: vi.fn(),
}));

import app from '../src/app';
import { calcularPrecio } from '../src/catalogo';
import * as db from '../src/db';
import { sesiones } from '../src/middleware/sesion';

const inputBase = {
  nombre: 'Cafe de prueba',
  tipo: 'EXPRESO',
  variedad: 'Brasil',
  tamanio: 'Mediano',
  gramosCafe: 20,
  precioBase: '2500.00',
  precioPorGramo: '10.00',
  descripcion: 'Descripcion de prueba',
};

const mutationCrear = `
  mutation Crear($input: DatosProductoAdminInput!) {
    crearProductoAdmin(input: $input) {
      id nombre tipo variedad tamanio gramosCafe precioBase precioPorGramo descripcion precio
    }
  }
`;

const mutationActualizar = `
  mutation Actualizar($id: ID!, $input: DatosProductoAdminInput!) {
    actualizarProductoAdmin(id: $id, input: $input) {
      id nombre tipo variedad tamanio gramosCafe precioBase precioPorGramo descripcion precio
    }
  }
`;

function crearSesionAdmin() {
  const id = randomBytes(32).toString('hex');
  const token = randomBytes(32).toString('hex');
  const ahora = Date.now();
  sesiones.set(id, {
    usuario: { id: 1, username: 'admin-limites', rol: 'admin', nombre: null },
    creadaEn: ahora,
    expiraEn: ahora + 60_000,
    csrfToken: token,
  });
  return { id, token };
}

function mockearPersistenciaProducto(id = 99) {
  vi.mocked(db.query).mockImplementationOnce(async (_sql, parametros = []) => ({
    rows: [{
      id,
      nombre: parametros[0],
      tipo: parametros[1],
      variedad: parametros[2],
      tamano: parametros[3],
      gramos: parametros[4],
      precio_base: parametros[5],
      precio_por_gramo: parametros[6],
      descripcion: parametros[7],
      activo: true,
    }],
    rowCount: 1,
    command: 'INSERT',
    oid: 0,
    fields: [],
  }));
}

describe('03-precio CA-4 y CA-6: calculo decimal exacto compartido', () => {
  beforeEach(() => {
    sesiones.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    sesiones.clear();
  });

  it('CA-4: calcula exactamente 3 para base 0.03, 3 gramos y 0.99 por gramo y lo expone en GraphQL', async () => {
    const exacto = calcularPrecio({
      gramos: 3,
      precio_por_gramo: '0.99',
      precio_base: '0.03',
    });
    expect(exacto).toBe(3);

    vi.mocked(db.query).mockResolvedValueOnce({
      rows: [{
        id: 10,
        nombre: 'Cafe exacto',
        tipo: 'espresso',
        variedad: 'Colombia',
        tamano: 'Pocillo',
        gramos: 3,
        precio_base: '0.03',
        precio_por_gramo: '0.99',
        descripcion: 'Exacto',
        activo: true,
      }],
      rowCount: 1,
      command: 'SELECT',
      oid: 0,
      fields: [],
    });

    const respuesta = await request(app)
      .post('/graphql')
      .send({
        query: 'query Producto($id: ID!) { producto(id: $id) { id precio } }',
        variables: { id: '10' },
      });

    expect(respuesta.body.errors).toBeUndefined();
    expect(respuesta.body.data).toEqual({
      producto: { id: '10', precio: 3 },
    });
  });

  it('CA-6: conserva precios fraccionarios exactos sin redondear para consumidores REST', () => {
    expect(
      calcularPrecio({ gramos: 1, precio_por_gramo: '0.20', precio_base: '0.10' }),
    ).toBe(0.3);
    expect(
      calcularPrecio({ gramos: 0, precio_por_gramo: '0.00', precio_base: '10.25' }),
    ).toBe(10.25);
  });
});

describe('35-panel-restante CA-2a: limites UTF-16 de texto y valores sin recortar', () => {
  beforeEach(() => {
    sesiones.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    sesiones.clear();
  });

  it('CA-2a: acepta valores exactamente en los limites UTF-16 sin recortar ni normalizar', async () => {
    const actual = crearSesionAdmin();
    const nombreExacto = ` ${'n'.repeat(116)}😀 `;
    const descripcionExacta = `${'d'.repeat(1998)}😀`;
    const tamanioExacto = `${'t'.repeat(38)}😀`;

    expect(nombreExacto.length).toBe(120);
    expect(descripcionExacta.length).toBe(2000);
    expect(tamanioExacto.length).toBe(40);

    mockearPersistenciaProducto(41);

    const respuesta = await request(app)
      .post('/graphql')
      .set('Cookie', `sid=${actual.id}`)
      .set('X-CSRF-Token', actual.token)
      .send({
        query: mutationCrear,
        variables: {
          input: {
            ...inputBase,
            nombre: nombreExacto,
            descripcion: descripcionExacta,
            tamanio: tamanioExacto,
            variedad: null,
            gramosCafe: null,
            precioBase: '100.00',
            precioPorGramo: '0.00',
          },
        },
      });

    expect(respuesta.body.errors).toBeUndefined();
    expect(respuesta.body.data.crearProductoAdmin).toMatchObject({
      id: '41',
      nombre: nombreExacto,
      descripcion: descripcionExacta,
      tamanio: tamanioExacto,
      variedad: null,
      gramosCafe: null,
      precio: 100,
    });
    expect(db.query).toHaveBeenCalledOnce();
    const [, parametros] = vi.mocked(db.query).mock.calls[0];
    expect(parametros?.[0]).toBe(nombreExacto);
    expect(parametros?.[3]).toBe(tamanioExacto);
    expect(parametros?.[7]).toBe(descripcionExacta);
  });

  it('CA-2a: acepta descripcion vacia y tamanio null', async () => {
    const actual = crearSesionAdmin();
    mockearPersistenciaProducto(42);

    const respuesta = await request(app)
      .post('/graphql')
      .set('Cookie', `sid=${actual.id}`)
      .set('X-CSRF-Token', actual.token)
      .send({
        query: mutationCrear,
        variables: {
          input: {
            ...inputBase,
            descripcion: '',
            tamanio: null,
          },
        },
      });

    expect(respuesta.body.errors).toBeUndefined();
    expect(respuesta.body.data.crearProductoAdmin).toMatchObject({
      id: '42',
      descripcion: '',
      tamanio: null,
    });
  });

  it.each([
    ['nombre de 121 unidades UTF-16 con emoji', { ...inputBase, nombre: `${'n'.repeat(119)}😀` }],
    ['descripcion de 2001 unidades UTF-16 con emoji', { ...inputBase, descripcion: `${'d'.repeat(1999)}😀` }],
    ['tamanio de 41 unidades UTF-16 con emoji', { ...inputBase, tamanio: `${'t'.repeat(39)}😀` }],
    ['variedad fuera de lista permitida', { ...inputBase, variedad: 'Perú' }],
  ])('CA-2a: rechaza %s con BAD_USER_INPUT antes de escribir', async (_caso, producto) => {
    const actual = crearSesionAdmin();

    const respuesta = await request(app)
      .post('/graphql')
      .set('Cookie', `sid=${actual.id}`)
      .set('X-CSRF-Token', actual.token)
      .send({
        query: mutationCrear,
        variables: { input: producto },
      });

    expect(respuesta.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
    expect(respuesta.body.errors[0].path).toEqual(['crearProductoAdmin']);
    expect(db.query).not.toHaveBeenCalled();
  });

  it('CA-2a: rechaza al actualizar un producto si nombre supera 120 unidades UTF-16', async () => {
    const actual = crearSesionAdmin();

    const respuesta = await request(app)
      .post('/graphql')
      .set('Cookie', `sid=${actual.id}`)
      .set('X-CSRF-Token', actual.token)
      .send({
        query: mutationActualizar,
        variables: {
          id: '1',
          input: { ...inputBase, nombre: `${'a'.repeat(119)}😀` },
        },
      });

    expect(respuesta.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
    expect(respuesta.body.errors[0].path).toEqual(['actualizarProductoAdmin']);
    expect(db.query).not.toHaveBeenCalled();
  });
});

describe('35-panel-restante CA-2b y 03-precio CA-5: precio final exacto representable', () => {
  beforeEach(() => {
    sesiones.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    sesiones.clear();
  });

  it.each([
    ['componentes decimales con precio exacto 3', { gramosCafe: 3, precioBase: '0.03', precioPorGramo: '0.99' }, 3],
    ['limite superior exacto 2147483647', { gramosCafe: 22, precioBase: '1.00', precioPorGramo: '97612893.00' }, 2147483647],
  ])('CA-2b: acepta %s al crear producto', async (_caso, precios, esperado) => {
    const actual = crearSesionAdmin();
    mockearPersistenciaProducto(50);

    const respuesta = await request(app)
      .post('/graphql')
      .set('Cookie', `sid=${actual.id}`)
      .set('X-CSRF-Token', actual.token)
      .send({
        query: mutationCrear,
        variables: { input: { ...inputBase, ...precios } },
      });

    expect(respuesta.body.errors).toBeUndefined();
    expect(respuesta.body.data.crearProductoAdmin.precio).toBe(esperado);
    expect(db.query).toHaveBeenCalledOnce();
  });

  it.each([
    ['precio final fraccionario', { gramosCafe: 1, precioBase: '0.03', precioPorGramo: '0.99' }],
    ['precio final superior a 2147483647', { gramosCafe: 22, precioBase: '2.00', precioPorGramo: '97612893.00' }],
  ])('CA-2b y CA-5: rechaza %s con BAD_USER_INPUT sin redondear ni escribir', async (_caso, precios) => {
    const actual = crearSesionAdmin();

    const respuesta = await request(app)
      .post('/graphql')
      .set('Cookie', `sid=${actual.id}`)
      .set('X-CSRF-Token', actual.token)
      .send({
        query: mutationCrear,
        variables: { input: { ...inputBase, ...precios } },
      });

    expect(respuesta.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
    expect(respuesta.body.errors[0].path).toEqual(['crearProductoAdmin']);
    expect(db.query).not.toHaveBeenCalled();
  });

  it('CA-2b y CA-5: rechaza precio final fraccionario al actualizar producto sin escribir', async () => {
    const actual = crearSesionAdmin();

    const respuesta = await request(app)
      .post('/graphql')
      .set('Cookie', `sid=${actual.id}`)
      .set('X-CSRF-Token', actual.token)
      .send({
        query: mutationActualizar,
        variables: {
          id: '1',
          input: { ...inputBase, gramosCafe: 1, precioBase: '1.00', precioPorGramo: '0.50' },
        },
      });

    expect(respuesta.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
    expect(respuesta.body.errors[0].path).toEqual(['actualizarProductoAdmin']);
    expect(db.query).not.toHaveBeenCalled();
  });
});
