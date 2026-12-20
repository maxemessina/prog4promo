
import { test, before, describe } from 'node:test';
import assert from 'node:assert/strict';
import { agente, prepararBase } from './helpers';

describe('API GraphQL del catálogo', () => {
  before(async () => {
    await prepararBase();
  });

  test('consulta productos devuelve el catálogo completo', async () => {
    const res = await agente()
      .post('/graphql')
      .send({
        query: '{ productos { id nombre tipo variedad precio } }',
      });

    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.body.data.productos));
    assert.equal(res.body.data.productos.length, 20);
  });

  test('consulta producto(id) devuelve un producto específico', async () => {
    const res = await agente()
      .post('/graphql')
      .send({
        query: '{ producto(id: "19") { id nombre tipo precio } }',
      });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.producto.id, '19');
    assert.equal(res.body.data.producto.nombre, 'Muffin de chocolate');
    assert.equal(res.body.data.producto.precio, 2500);
  });

  test('consulta variedades devuelve los orígenes disponibles', async () => {
    const res = await agente()
      .post('/graphql')
      .send({
        query: '{ variedades }',
      });

    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.body.data.variedades));
    assert.ok(res.body.data.variedades.includes('Brasil'));
    assert.ok(res.body.data.variedades.includes('Colombia'));
    assert.ok(res.body.data.variedades.includes('Etiopía'));
  });

  test('filtro tipo devuelve solamente productos del tipo solicitado', async () => {
    const res = await agente()
      .post('/graphql')
      .send({
        query: '{ productos(tipo: "pasteleria") { nombre tipo } }',
      });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.productos.length, 2);
    assert.ok(
      res.body.data.productos.every(
        (producto: { tipo: string }) => producto.tipo === 'pasteleria'
      )
    );
  });

  test('filtro variedad devuelve productos del origen solicitado', async () => {
    const res = await agente()
      .post('/graphql')
      .send({
        query: '{ productos(variedad: "Brasil") { nombre variedad } }',
      });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.productos.length, 6);
    assert.ok(
      res.body.data.productos.every(
        (producto: { variedad: string }) => producto.variedad === 'Brasil'
      )
    );
  });

  test('filtro q busca productos por texto', async () => {
    const res = await agente()
      .post('/graphql')
      .send({
        query: '{ productos(q: "Muffin") { nombre } }',
      });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.productos.length, 1);
    assert.equal(
      res.body.data.productos[0].nombre,
      'Muffin de chocolate'
    );
  });
});
