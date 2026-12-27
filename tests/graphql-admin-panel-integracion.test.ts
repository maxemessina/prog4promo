import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { PoolClient, QueryResult, QueryResultRow } from 'pg';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/db', async (importOriginal) => ({
  ...await importOriginal<typeof import('../src/db')>(),
  query: vi.fn(),
}));

import app from '../src/app';
import * as db from '../src/db';
import { sesiones } from '../src/middleware/sesion';
import * as reportes from '../src/services/reportes.service';

const habilitada = process.env.TFGCO17_DB_INTEGRATION === 'true';
const camposProducto = 'id nombre tipo variedad tamanio gramosCafe precioBase precioPorGramo descripcion precio';
const input = {
  nombre: 'Producto nuevo',
  tipo: 'EXPRESO',
  variedad: 'Brasil',
  tamanio: 'Mediano',
  gramosCafe: 20,
  precioBase: '2500.00',
  precioPorGramo: '10.00',
  descripcion: 'Descripción nueva',
};

describe.skipIf(!habilitada)('TFGCO-17: panel administrativo con PostgreSQL aislado', () => {
  let conexion: PoolClient;
  let idSesion: string;
  let token: string;
  let colaConsultas: Promise<void> = Promise.resolve();

  beforeAll(async () => {
    if (
      process.env.NODE_ENV !== 'test' ||
      process.env.DB_HOST !== '127.0.0.1' ||
      process.env.DB_NAME !== 'origen_tfgco17_test' ||
      process.env.DB_USER !== 'tfgco17_test' ||
      !process.env.DB_PORT
    ) {
      throw new Error('La integracion requiere la base local aislada de TFGCO-17');
    }
    conexion = await db.pool.connect();
    const destino = await conexion.query<{ nombre: string; usuario: string }>(
      'SELECT current_database() AS nombre, current_user AS usuario',
    );
    if (destino.rows[0]?.nombre !== 'origen_tfgco17_test' || destino.rows[0]?.usuario !== 'tfgco17_test') {
      throw new Error('La base conectada no coincide con la base aislada de TFGCO-17');
    }
    const esquema = readFileSync(path.join(process.cwd(), 'docker', 'initdb', '01-esquema.sql'), 'utf8')
      .replaceAll('CREATE TABLE IF NOT EXISTS', 'CREATE TEMPORARY TABLE IF NOT EXISTS');
    await conexion.query(esquema);
    await conexion.query('SET search_path TO pg_temp');
    // Las tablas temporales comparten una sola conexion, tambien en consultas paralelas.
    vi.mocked(db.query).mockImplementation(
      <T extends QueryResultRow = QueryResultRow>(sql: string, parametros: unknown[] = []): Promise<QueryResult<T>> => {
        const resultado = colaConsultas.then(() => conexion.query<T>(sql, parametros));
        colaConsultas = resultado.then(() => undefined, () => undefined);
        return resultado;
      },
    );
  });

  beforeEach(async () => {
    sesiones.clear();
    await conexion.query('TRUNCATE pg_temp.pedido_items, pg_temp.pedidos, pg_temp.productos RESTART IDENTITY');
    await conexion.query(`
      INSERT INTO pg_temp.productos
        (nombre, tipo, variedad, tamano, gramos, precio_base, precio_por_gramo, descripcion)
      SELECT 'Cafe ' || lpad(n::text, 2, '0'), 'espresso', 'Brasil', 'Mediano',
             n, 2500.00, 10.00, 'Descripcion ' || n::text
        FROM generate_series(1, 25) AS n
    `);
    await conexion.query(`
      INSERT INTO pg_temp.productos
        (nombre, tipo, variedad, tamano, gramos, precio_base, precio_por_gramo, descripcion)
      VALUES ('Cafe Colombia', 'filtrado', 'Colombia', 'Pocillo', 6, 3200.00, 10.00, 'Otro origen')
    `);
    await conexion.query("INSERT INTO pg_temp.pedidos (total) VALUES (2500.00), (400.00)");
    await conexion.query(`
      INSERT INTO pg_temp.pedido_items (pedido_id, producto_id, cantidad, precio_unitario)
      SELECT 1, id, 1, 100.00 FROM pg_temp.productos WHERE variedad = 'Brasil'
    `);
    await conexion.query('INSERT INTO pg_temp.pedido_items (pedido_id, producto_id, cantidad, precio_unitario) VALUES (2, 26, 2, 200.00)');
    idSesion = randomBytes(32).toString('hex');
    token = randomBytes(32).toString('hex');
    const ahora = Date.now();
    sesiones.set(idSesion, {
      usuario: { id: 1, username: 'admin-prueba', rol: 'admin', nombre: null },
      creadaEn: ahora,
      expiraEn: ahora + 60_000,
      csrfToken: token,
    });
  });

  afterEach(() => sesiones.clear());

  afterAll(async () => {
    if (conexion) {
      conexion.release();
    }
    await db.pool.end();
  });

  function ejecutar(query: string, variables?: Record<string, unknown>) {
    return request(app).post('/graphql')
      .set('Cookie', `sid=${idSesion}`)
      .set('X-CSRF-Token', token)
      .send({ query, variables });
  }

  it('CA-3: recorre todos los productos por id y conserva los datos editables', async () => {
    const query = `query Productos($despuesId: ID, $limit: Int!) {
      productosAdmin(despuesId: $despuesId, limit: $limit) { ${camposProducto} }
    }`;
    const primera = await ejecutar(query, { limit: 20 });
    expect(primera.body.errors).toBeUndefined();
    expect(primera.body.data.productosAdmin).toHaveLength(20);
    const segunda = await ejecutar(query, {
      despuesId: primera.body.data.productosAdmin[19].id,
      limit: 20,
    });
    expect(segunda.body.errors).toBeUndefined();
    const productos = [...primera.body.data.productosAdmin, ...segunda.body.data.productosAdmin];
    expect(productos.map((producto: { id: string }) => producto.id))
      .toEqual(Array.from({ length: 26 }, (_, indice) => String(indice + 1)));
    expect(productos[0]).toEqual({
      id: '1', nombre: 'Cafe 01', tipo: 'EXPRESO', variedad: 'Brasil',
      tamanio: 'Mediano', gramosCafe: 1, precioBase: '2500.00',
      precioPorGramo: '10.00', descripcion: 'Descripcion 1', precio: 2510,
    });
  });

  it('CA-4: crea el producto, conserva sus campos y lo refleja en el catalogo', async () => {
    const respuesta = await ejecutar(
      `mutation Crear($input: DatosProductoAdminInput!) { crearProductoAdmin(input: $input) { ${camposProducto} } }`,
      { input },
    );
    expect(respuesta.body.errors).toBeUndefined();
    const producto = respuesta.body.data.crearProductoAdmin;
    expect(producto).toEqual({ id: '27', ...input, precio: 2700 });
    const guardado = await conexion.query('SELECT nombre, gramos, precio_base, precio_por_gramo, descripcion FROM pg_temp.productos WHERE id = $1', [producto.id]);
    expect(guardado.rows[0]).toEqual({
      nombre: input.nombre, gramos: 20, precio_base: '2500.00',
      precio_por_gramo: '10.00', descripcion: input.descripcion,
    });
    const catalogo = await ejecutar('query Producto($id: ID!) { producto(id: $id) { id nombre precio } }', { id: producto.id });
    expect(catalogo.body.errors).toBeUndefined();
    expect(catalogo.body.data.producto).toEqual({ id: producto.id, nombre: input.nombre, precio: 2700 });
  });

  it('CA-4: actualiza los campos y el precio del producto existente', async () => {
    const editado = { ...input, nombre: 'Cafe editado', gramosCafe: 15, precioBase: '2000.00', precioPorGramo: '20.00' };
    const respuesta = await ejecutar(
      `mutation Actualizar($id: ID!, $input: DatosProductoAdminInput!) { actualizarProductoAdmin(id: $id, input: $input) { ${camposProducto} } }`,
      { id: '1', input: editado },
    );
    expect(respuesta.body.errors).toBeUndefined();
    expect(respuesta.body.data.actualizarProductoAdmin).toEqual({ id: '1', ...editado, precio: 2300 });
    const guardado = await conexion.query('SELECT nombre, gramos, precio_base, precio_por_gramo, descripcion FROM pg_temp.productos WHERE id = $1', [1]);
    expect(guardado.rows[0]).toEqual({
      nombre: editado.nombre, gramos: 15, precio_base: '2000.00',
      precio_por_gramo: '20.00', descripcion: editado.descripcion,
    });
    const catalogo = await ejecutar('query Producto($id: ID!) { producto(id: $id) { id nombre precio } }', { id: '1' });
    expect(catalogo.body.data.producto).toEqual({ id: '1', nombre: editado.nombre, precio: 2300 });
  });

  it('CA-5: la baja oculta el producto sin borrar su historia', async () => {
    const respuesta = await ejecutar('mutation Desactivar($id: ID!) { desactivarProductoAdmin(id: $id) }', { id: '1' });
    expect(respuesta.body.errors).toBeUndefined();
    expect(respuesta.body.data.desactivarProductoAdmin).toBe(true);
    const filas = await conexion.query('SELECT activo FROM pg_temp.productos WHERE id = $1', [1]);
    const historia = await conexion.query('SELECT pedido_id, cantidad FROM pg_temp.pedido_items WHERE producto_id = $1', [1]);
    expect(filas.rows).toEqual([{ activo: false }]);
    expect(historia.rows).toEqual([{ pedido_id: 1, cantidad: 1 }]);
    const catalogo = await ejecutar('query Producto($id: ID!) { producto(id: $id) { id } }', { id: '1' });
    expect(catalogo.body.data.producto).toBeNull();
    const lista = await ejecutar('query Productos { productosAdmin(limit: 100) { id } }');
    expect(lista.body.data.productosAdmin.map((producto: { id: string }) => producto.id)).not.toContain('1');
  });

  it('CA-2: rechaza un nombre duplicado sin crear otra fila', async () => {
    const respuesta = await ejecutar(
      'mutation Crear($input: DatosProductoAdminInput!) { crearProductoAdmin(input: $input) { id } }',
      { input: { ...input, nombre: 'Cafe 01' } },
    );
    expect(respuesta.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
    expect(respuesta.body.errors[0].path).toEqual(['crearProductoAdmin']);
    const filas = await conexion.query("SELECT COUNT(*)::int AS cantidad FROM pg_temp.productos WHERE nombre = 'Cafe 01'");
    expect(filas.rows[0].cantidad).toBe(1);
  });

  it('CA-2: informa NOT_FOUND al modificar un producto inexistente', async () => {
    const respuesta = await ejecutar(
      'mutation Actualizar($id: ID!, $input: DatosProductoAdminInput!) { actualizarProductoAdmin(id: $id, input: $input) { id } }',
      { id: '999', input },
    );
    expect(respuesta.body.errors[0].extensions.code).toBe('NOT_FOUND');
    expect(respuesta.body.errors[0].path).toEqual(['actualizarProductoAdmin']);
  });

  const resumenQuery = `query Resumen {
    resumenVentasAdmin {
      facturado pedidos ticketPromedio
      masVendido { id nombre tipo unidades }
      cantidadPorTipo { tipo unidades }
    }
  }`;

  it('CA-6: el resumen coincide con las consultas de reportes existentes', async () => {
    const facturacion = await reportes.facturacion();
    const promedio = await reportes.ticketPromedio();
    const respuesta = await ejecutar(resumenQuery);
    expect(respuesta.body.errors).toBeUndefined();
    expect(respuesta.body.data.resumenVentasAdmin).toEqual({
      facturado: String(facturacion.facturado),
      pedidos: String(facturacion.pedidos),
      ticketPromedio: String(promedio.promedio),
      masVendido: { id: '26', nombre: 'Cafe Colombia', tipo: 'FILTRADO', unidades: '2' },
      cantidadPorTipo: expect.arrayContaining([
        { tipo: 'EXPRESO', unidades: '25' },
        { tipo: 'FILTRADO', unidades: '2' },
      ]),
    });
    expect(respuesta.body.data.resumenVentasAdmin.cantidadPorTipo).toHaveLength(2);
  });

  it('CA-6: sin pedidos devuelve ceros, lista vacia y mas vendido null', async () => {
    await conexion.query('TRUNCATE pg_temp.pedido_items, pg_temp.pedidos RESTART IDENTITY');
    const respuesta = await ejecutar(resumenQuery);
    expect(respuesta.body.errors).toBeUndefined();
    expect(respuesta.body.data.resumenVentasAdmin).toEqual({
      facturado: '0', pedidos: '0', ticketPromedio: '0',
      masVendido: null, cantidadPorTipo: [],
    });
  });

  it('CA-7: pagina todas las ventas de una variedad sin mezclar otras', async () => {
    const query = `query Ventas($variedad: String!, $despuesProductoId: ID, $limit: Int!) {
      ventasVariedadAdmin(variedad: $variedad, despuesProductoId: $despuesProductoId, limit: $limit) {
        productoId variedad nombre unidades total
      }
    }`;
    const primera = await ejecutar(query, { variedad: 'Brasil', limit: 20 });
    expect(primera.body.errors).toBeUndefined();
    expect(primera.body.data.ventasVariedadAdmin).toHaveLength(20);
    const segunda = await ejecutar(query, {
      variedad: 'Brasil', limit: 20,
      despuesProductoId: primera.body.data.ventasVariedadAdmin[19].productoId,
    });
    expect(segunda.body.errors).toBeUndefined();
    const ventas = [...primera.body.data.ventasVariedadAdmin, ...segunda.body.data.ventasVariedadAdmin];
    expect(ventas).toEqual(Array.from({ length: 25 }, (_, indice) => ({
      productoId: String(indice + 1), variedad: 'Brasil',
      nombre: `Cafe ${String(indice + 1).padStart(2, '0')}`,
      unidades: '1', total: '100.00',
    })));
  });

  it('CA-8: una variedad no permitida devuelve una lista vacia', async () => {
    const respuesta = await ejecutar(
      'query Ventas($variedad: String!) { ventasVariedadAdmin(variedad: $variedad) { productoId } }',
      { variedad: 'Otra' },
    );
    expect(respuesta.body.errors).toBeUndefined();
    expect(respuesta.body.data.ventasVariedadAdmin).toEqual([]);
  });

  it('CA-8: un empate de unidades elige el menor id', async () => {
    await conexion.query('UPDATE pg_temp.pedido_items SET cantidad = 2 WHERE producto_id = 1');
    const respuesta = await ejecutar(resumenQuery);
    expect(respuesta.body.errors).toBeUndefined();
    expect(respuesta.body.data.resumenVentasAdmin.masVendido).toEqual({
      id: '1', nombre: 'Cafe 01', tipo: 'EXPRESO', unidades: '2',
    });
  });

  it('CA-7: conserva importes grandes y centavos sin perdida de precision', async () => {
    await conexion.query(`
      UPDATE pg_temp.pedido_items SET cantidad = 2147483647, precio_unitario = 99999999.99
       WHERE producto_id = 1
    `);
    const respuesta = await ejecutar(
      'query Ventas { ventasVariedadAdmin(variedad: "Brasil", limit: 1) { productoId unidades total } }',
    );
    expect(respuesta.body.errors).toBeUndefined();
    expect(respuesta.body.data.ventasVariedadAdmin).toEqual([{
      productoId: '1', unidades: '2147483647', total: '214748364678525163.53',
    }]);
    const resumen = await ejecutar(resumenQuery);
    expect(resumen.body.errors).toBeUndefined();
    expect(resumen.body.data.resumenVentasAdmin.cantidadPorTipo).toContainEqual({
      tipo: 'EXPRESO', unidades: '2147483671',
    });
  });

  it('CA-8: ordena las unidades numericamente, no como texto', async () => {
    await conexion.query('UPDATE pg_temp.pedido_items SET cantidad = 100 WHERE producto_id = 26');
    const respuesta = await ejecutar(resumenQuery);
    expect(respuesta.body.errors).toBeUndefined();
    expect(respuesta.body.data.resumenVentasAdmin.masVendido).toEqual({
      id: '26', nombre: 'Cafe Colombia', tipo: 'FILTRADO', unidades: '100',
    });
  });
});
