import { test, before, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  agente,
  crearUsuarioDePrueba,
  graphql,
  login,
  prepararBase,
  productoPorNombre,
} from './helpers';

const MUTACION_CREAR_PEDIDO = `
  mutation CrearPedido($input: NuevoPedidoInput!) {
    crearPedido(input: $input) {
      id
      estado
      total
      mesa { id numero }
      items { cantidad subtotal producto { id nombre } }
    }
  }
`;

describe('Pedidos (GraphQL)', () => {
  before(async () => {
    await prepararBase();
    await crearUsuarioDePrueba('func_cliente', 'Clave_Funcional_2024!', 'cliente');
    await crearUsuarioDePrueba('func_barista_ped', 'Clave_Funcional_2024!', 'barista');
  });

  test('Mutation.crearPedido calcula el total del pedido', async () => {
    const espresso = await productoPorNombre('Espresso Pocillo Colombia'); // $5740
    const muffin = await productoPorNombre('Muffin de chocolate'); // $2500

    const http = agente();
    await login(http, 'func_cliente', 'Clave_Funcional_2024!');

    const res = await graphql(http, MUTACION_CREAR_PEDIDO, {
      input: {
        mesaId: 3,
        items: [
          { productoId: String(espresso.id), cantidad: 2 },
          { productoId: String(muffin.id), cantidad: 1 },
        ],
      },
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.errors, undefined);
    const pedido = res.body.data.crearPedido;
    assert.equal(pedido.mesa.numero, 3);
    assert.equal(pedido.estado, 'PENDIENTE');
    assert.equal(pedido.total, 13980);
    assert.equal(pedido.items.length, 2);
  });

  test('el total es la suma de calcularPrecio() por cantidad', async () => {
    const filtrado = await productoPorNombre('Filtrado Taza grande Brasil'); // $6700
    const http = agente();
    await login(http, 'func_cliente', 'Clave_Funcional_2024!');

    const res = await graphql(http, MUTACION_CREAR_PEDIDO, {
      input: {
        mesaId: 1,
        items: [{ productoId: String(filtrado.id), cantidad: 3 }],
      },
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.errors, undefined);
    assert.equal(res.body.data.crearPedido.total, 6700 * 3);
  });

  test('Query.pedidos lista los pedidos al personal autorizado', async () => {
    const http = agente();
    await login(http, 'func_barista_ped', 'Clave_Funcional_2024!');

    const res = await graphql(http, 'query Pedidos { pedidos(limit: 50) { id estado total } }');
    assert.equal(res.status, 200);
    assert.equal(res.body.errors, undefined);
    assert.ok(Array.isArray(res.body.data.pedidos));
    assert.ok(res.body.data.pedidos.length >= 2);
  });

  test('Query.pedido devuelve el pedido con sus items sin sesión', async () => {
    const etiopia = await productoPorNombre('Espresso Taza grande Etiopía'); // $11140
    const cliente = agente();
    await login(cliente, 'func_cliente', 'Clave_Funcional_2024!');

    const creado = await graphql(cliente, MUTACION_CREAR_PEDIDO, {
      input: {
        mesaId: 7,
        items: [{ productoId: String(etiopia.id), cantidad: 1 }],
      },
    });

    const pedidoId = creado.body.data.crearPedido.id;
    const res = await graphql(
      agente(),
      'query Pedido($id: ID!) { pedido(id: $id) { id total items { cantidad } } }',
      { id: pedidoId },
    );
    assert.equal(res.status, 200);
    assert.equal(res.body.errors, undefined);
    assert.equal(res.body.data.pedido.items.length, 1);
    assert.equal(res.body.data.pedido.total, 11140);
  });

  test('el estado de un pedido se puede actualizar por el barista', async () => {
    const colombia = await productoPorNombre('Espresso Pocillo Colombia');
    const cliente = agente();
    await login(cliente, 'func_cliente', 'Clave_Funcional_2024!');

    const creado = await graphql(cliente, MUTACION_CREAR_PEDIDO, {
      input: {
        mesaId: 2,
        items: [{ productoId: String(colombia.id), cantidad: 1 }],
      },
    });

    const barista = agente();
    await login(barista, 'func_barista_ped', 'Clave_Funcional_2024!');
    const res = await graphql(
      barista,
      'mutation CambiarEstado($id: ID!, $estado: EstadoPedido!) { cambiarEstadoPedido(id: $id, estado: $estado) { id estado } }',
      { id: creado.body.data.crearPedido.id, estado: 'EN_PREPARACION' },
    );

    assert.equal(res.status, 200);
    assert.equal(res.body.errors, undefined);
    assert.equal(res.body.data.cambiarEstadoPedido.estado, 'EN_PREPARACION');
  });
});
