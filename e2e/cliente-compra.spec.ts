
import { test, expect, type APIRequestContext } from '@playwright/test';
import { reiniciarDatos } from './fixtures';

test.beforeEach(async ({ playwright, baseURL }) => {
  await reiniciarDatos(playwright, baseURL);
});

const graphql = async (
  request: APIRequestContext,
  query: string,
  variables?: Record<string, unknown>,
) => {
  const csrfResponse = await request.post('/graphql', {
    data: { query: 'query TokenCsrf { tokenCsrf }' },
  });
  expect(csrfResponse.ok()).toBeTruthy();

  const csrfBody = await csrfResponse.json() as {
    data?: { tokenCsrf?: string };
    errors?: Array<{ message: string }>;
  };
  expect(csrfBody.errors).toBeUndefined();
  const token = csrfBody.data?.tokenCsrf;
  expect(typeof token).toBe('string');

  const response = await request.post('/graphql', {
    headers: { 'X-CSRF-Token': token as string },
    data: { query, variables },
  });

  expect(response.ok()).toBeTruthy();

  return response.json() as Promise<{
    data?: Record<string, unknown>;
    errors?: Array<{ message: string; extensions?: { code?: string } }>;
  }>;
};

test('cliente crea pedido y barista lo prepara hasta LISTO', async ({ playwright }) => {
  const clienteRequest = await playwright.request.newContext({
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000',
  });

  const baristaRequest = await playwright.request.newContext({
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000',
  });

  try {
    // Cliente inicia sesión.
    const loginCliente = await graphql(
      clienteRequest,
      `mutation {
        login(usuario: "cliente", contrasena: "cliente") {
          rol
        }
      }`,
    );

    expect(loginCliente.errors).toBeUndefined();
    expect(loginCliente.data?.login).toMatchObject({ rol: 'CLIENTE' });

    // Cliente consulta el catálogo.
    const catalogo = await graphql(
      clienteRequest,
      `query {
        productos(limit: 20) {
          id
          precio
        }
      }`,
    );

    expect(catalogo.errors).toBeUndefined();

    const productos = catalogo.data?.productos as Array<{
      id: string;
      precio: number;
    }>;

    expect(productos.length).toBeGreaterThan(0);

    const producto = productos[0];

    // Cliente crea el pedido.
    const creacion = await graphql(
      clienteRequest,
      `mutation CrearPedido($input: NuevoPedidoInput!) {
        crearPedido(input: $input) {
          id
          estado
          total
        }
      }`,
      {
        input: {
          mesaId: 4,
          items: [{ productoId: producto.id, cantidad: 1 }],
        },
      },
    );

    expect(creacion.errors).toBeUndefined();

    const pedido = creacion.data?.crearPedido as {
      id: string;
      estado: string;
      total: number;
    };

    expect(pedido.estado).toBe('PENDIENTE');
    expect(pedido.total).toBe(producto.precio);

    // Barista inicia su propia sesión independiente.
    const loginBarista = await graphql(
      baristaRequest,
      `mutation {
        login(usuario: "barista", contrasena: "cafe123") {
          rol
        }
      }`,
    );

    expect(loginBarista.errors).toBeUndefined();
    expect(loginBarista.data?.login).toMatchObject({ rol: 'BARISTA' });

    // Barista encuentra el pedido creado por el cliente.
    const cola = await graphql(
      baristaRequest,
      `query {
        pedidos(estado: PENDIENTE, limit: 100) {
          id
          estado
          total
        }
      }`,
    );

    expect(cola.errors).toBeUndefined();

    const pedidos = cola.data?.pedidos as Array<{
      id: string;
      estado: string;
      total: number;
    }>;

    expect(pedidos).toContainEqual(
      expect.objectContaining({
        id: pedido.id,
        estado: 'PENDIENTE',
        total: pedido.total,
      }),
    );

    // Barista avanza el pedido.
    for (const estado of ['EN_PREPARACION', 'LISTO']) {
      const cambio = await graphql(
        baristaRequest,
        `mutation CambiarEstado($id: ID!, $estado: EstadoPedido!) {
          cambiarEstadoPedido(id: $id, estado: $estado) {
            id
            estado
          }
        }`,
        { id: pedido.id, estado },
      );

      expect(cambio.errors).toBeUndefined();
      expect(cambio.data?.cambiarEstadoPedido).toMatchObject({
        id: pedido.id,
        estado,
      });
    }

    // Verifica el estado final persistido.
    const consultaFinal = await graphql(
      baristaRequest,
      `query ConsultarPedido($id: ID!) {
        pedido(id: $id) {
          id
          estado
        }
      }`,
      { id: pedido.id },
    );

    expect(consultaFinal.errors).toBeUndefined();
    expect(consultaFinal.data?.pedido).toMatchObject({
      id: pedido.id,
      estado: 'LISTO',
    });
  } finally {
    await clienteRequest.dispose();
    await baristaRequest.dispose();
  }
});
