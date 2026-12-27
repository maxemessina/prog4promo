import { test, before, describe } from 'node:test';
import assert from 'node:assert/strict';
import { agente, graphql, prepararBase, productoPorNombre } from './helpers';

interface ProductoGraphql {
  id: string;
  nombre: string;
  tipo: string;
  precio: number;
  variedad: { nombre: string } | null;
}

describe('Catálogo de productos (GraphQL)', () => {
  before(async () => {
    await prepararBase();
  });

  test('Query.productos devuelve el catálogo completo', async () => {
    const res = await graphql(
      agente(),
      'query Productos { productos(limit: 100) { id nombre tipo precio variedad { nombre } } }',
    );
    assert.equal(res.status, 200);
    assert.equal(res.body.errors, undefined);
    const productos = res.body.data.productos as ProductoGraphql[];
    assert.ok(Array.isArray(productos));
    assert.equal(productos.length, 20, 'el catálogo tiene 20 productos');
  });

  test('el catálogo incluye café de los tres orígenes y pastelería', async () => {
    const res = await graphql(
      agente(),
      'query Productos { productos(limit: 100) { nombre } }',
    );
    const nombres = (res.body.data.productos as Array<{ nombre: string }>).map((p) => p.nombre);

    assert.ok(nombres.includes('Espresso Pocillo Colombia'));
    assert.ok(nombres.includes('Filtrado Taza grande Etiopía'));
    assert.ok(nombres.includes('Muffin de chocolate'));
    assert.ok(nombres.includes('Porción de torta selva negra'));
  });

  test('Query.productos filtra por tipo EXPRESO (9 espressos)', async () => {
    const res = await graphql(
      agente(),
      'query Productos($filtro: FiltroProductos) { productos(filtro: $filtro, limit: 100) { tipo } }',
      { filtro: { tipo: 'EXPRESO' } },
    );
    assert.equal(res.status, 200);
    const productos = res.body.data.productos as Array<{ tipo: string }>;
    assert.equal(productos.length, 9);
    assert.ok(productos.every((p) => p.tipo === 'EXPRESO'));
  });

  test('Query.productos filtra por tipo PASTELERIA (2 productos)', async () => {
    const res = await graphql(
      agente(),
      'query Productos($filtro: FiltroProductos) { productos(filtro: $filtro, limit: 100) { tipo } }',
      { filtro: { tipo: 'PASTELERIA' } },
    );
    assert.equal(res.status, 200);
    assert.equal(res.body.data.productos.length, 2);
  });

  test('Query.productos filtra por origen Colombia', async () => {
    const res = await graphql(
      agente(),
      'query Productos($filtro: FiltroProductos) { productos(filtro: $filtro, limit: 100) { variedad { nombre } } }',
      { filtro: { origen: 'Colombia' } },
    );
    assert.equal(res.status, 200);
    const productos = res.body.data.productos as Array<{ variedad: { nombre: string } | null }>;
    assert.equal(productos.length, 6, '3 tamaños de espresso + 3 de filtrado');
    assert.ok(productos.every((p) => p.variedad?.nombre === 'Colombia'));
  });

  test('Query.producto devuelve el precio de dominio y null si no existe', async () => {
    const espresso = await productoPorNombre('Espresso Mediano Colombia');
    assert.equal(espresso.precio, 7360);

    const existente = await graphql(
      agente(),
      'query Producto($id: ID!) { producto(id: $id) { id nombre precio } }',
      { id: String(espresso.id) },
    );
    assert.equal(existente.status, 200);
    assert.equal(existente.body.data.producto.precio, 7360);

    const ausente = await graphql(
      agente(),
      'query Producto($id: ID!) { producto(id: $id) { id } }',
      { id: '99999' },
    );
    assert.equal(ausente.status, 200);
    assert.equal(ausente.body.data.producto, null);
  });
});
