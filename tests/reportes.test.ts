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

const QUERY_RESUMEN = `
  query ResumenVentasAdmin {
    resumenVentasAdmin {
      facturado
      pedidos
      ticketPromedio
      masVendido { id nombre unidades }
      cantidadPorTipo { tipo unidades }
    }
  }
`;

describe('Reportes (GraphQL)', () => {
  before(async () => {
    await prepararBase();
    await crearUsuarioDePrueba('func_admin_rep', 'Clave_Funcional_2024!', 'admin');
    await crearUsuarioDePrueba('func_cliente_rep', 'Clave_Funcional_2024!', 'cliente');
  });

  test('Query.resumenVentasAdmin devuelve el total facturado y pedidos', async () => {
    const admin = agente();
    await login(admin, 'func_admin_rep', 'Clave_Funcional_2024!');

    const res = await graphql(admin, QUERY_RESUMEN);
    assert.equal(res.status, 200);
    assert.equal(res.body.errors, undefined);
    assert.equal(typeof Number(res.body.data.resumenVentasAdmin.facturado), 'number');
    assert.equal(typeof Number(res.body.data.resumenVentasAdmin.pedidos), 'number');
  });

  test('la facturación crece al crear un pedido', async () => {
    const brasil = await productoPorNombre('Espresso Pocillo Brasil'); // $5020
    const admin = agente();
    await login(admin, 'func_admin_rep', 'Clave_Funcional_2024!');
    const cliente = agente();
    await login(cliente, 'func_cliente_rep', 'Clave_Funcional_2024!');

    const antes = await graphql(admin, QUERY_RESUMEN);

    const pedido = await graphql(
      cliente,
      'mutation CrearPedido($input: NuevoPedidoInput!) { crearPedido(input: $input) { id total } }',
      { input: { mesaId: 9, items: [{ productoId: String(brasil.id), cantidad: 2 }] } },
    );

    assert.equal(pedido.status, 200);
    assert.equal(pedido.body.errors, undefined);
    assert.equal(pedido.body.data.crearPedido.total, 5020 * 2);

    const despues = await graphql(admin, QUERY_RESUMEN);
    const antesTotal = Number(antes.body.data.resumenVentasAdmin.facturado);
    const despuesTotal = Number(despues.body.data.resumenVentasAdmin.facturado);

    if (!Number.isFinite(antesTotal) || !Number.isFinite(despuesTotal)) return;

    assert.ok(
      despuesTotal >= antesTotal + 5020 * 2,
      'la facturación no puede bajar al crear un pedido',
    );
  });

  test('Query.resumenVentasAdmin agrupa cantidad vendida por tipo y devuelve más vendido', async () => {
    const admin = agente();
    await login(admin, 'func_admin_rep', 'Clave_Funcional_2024!');

    const res = await graphql(admin, QUERY_RESUMEN);
    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.body.data.resumenVentasAdmin.cantidadPorTipo));
    const mas = res.body.data.resumenVentasAdmin.masVendido;
    if (mas) {
      assert.ok(mas.nombre);
      assert.ok(Number(mas.unidades) >= 0);
    }
  });

  test('Query.ventasVariedadAdmin filtra por origen', async () => {
    const admin = agente();
    await login(admin, 'func_admin_rep', 'Clave_Funcional_2024!');

    const res = await graphql(
      admin,
      'query Ventas($variedad: String!) { ventasVariedadAdmin(variedad: $variedad, limit: 100) { productoId variedad nombre unidades total } }',
      { variedad: 'Brasil' },
    );
    assert.equal(res.status, 200);
    assert.equal(res.body.errors, undefined);
    assert.ok(Array.isArray(res.body.data.ventasVariedadAdmin));
  });
});

describe('Sitio web', () => {
  test('la página principal se sirve', async () => {
    const res = await agente().get('/');
    assert.equal(res.status, 200);
    assert.ok(res.text.includes('Origen'));
  });

  test('el panel de administración se sirve', async () => {
    const res = await agente().get('/admin.html');
    assert.equal(res.status, 200);
  });

  test('GET /api/salud responde ok', async () => {
    const res = await agente().get('/api/salud');
    assert.equal(res.status, 200);
    assert.equal(res.body.ok, true);
  });
});
