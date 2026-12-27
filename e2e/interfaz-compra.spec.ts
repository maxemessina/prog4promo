import { expect, test, type Page } from '@playwright/test';
import { autenticarAdmin, graphql, prepararDatos, reiniciarDatos } from './fixtures';

async function iniciarSesion(
  page: Page,
  usuario: string,
  contrasena: string,
  ruta = '/admin.html',
): Promise<void> {
  const respuesta = await page.goto(ruta);
  expect(respuesta?.status()).toBe(200);
  await page.locator('#login-usuario').fill(usuario);
  await page.locator('#login-password').fill(contrasena);
  await page.locator('#form-login button[type=submit]').click();
  await expect(page.locator('#vista-panel')).toBeVisible();
}

test.beforeEach(async ({ playwright, baseURL }) => {
  await reiniciarDatos(playwright, baseURL);
});

test('CA-1: resetear y sembrar preparan un catálogo reproducible', async ({ request, playwright, baseURL }) => {
  const consulta = 'query Catalogo { productos(limit: 100) { id nombre precio } }';
  const datos = await graphql<{ productos: Array<{ id: string; nombre: string; precio: number }> }>(
    request,
    consulta,
  );
  expect(datos.productos.map((producto) => producto.nombre)).toContain('Muffin de chocolate');
  const admin = await playwright.request.newContext({ baseURL });
  try {
    await autenticarAdmin(admin);
    const consultaUsuarios = 'query Usuarios { usuarios(limit: 100) { id usuario rol } }';
    const usuarios = await graphql<{ usuarios: Array<{ id: string; usuario: string; rol: string }> }>(
      admin,
      consultaUsuarios,
    );
    await prepararDatos(admin);
    expect(await graphql<typeof usuarios>(admin, consultaUsuarios)).toEqual(usuarios);
  } finally {
    await admin.dispose();
  }
  const repetidos = await graphql<typeof datos>(request, consulta);
  expect(repetidos).toEqual(datos);
});

test('CA-2 y CA-3: el cliente compra y el barista avanza el pedido desde la interfaz', async ({ browser, baseURL }) => {
  const cliente = await browser.newContext({ baseURL });
  const barista = await browser.newContext({ baseURL });
  try {
    const paginaCliente = await cliente.newPage();
    await iniciarSesion(paginaCliente, 'cliente', 'cliente');
    await paginaCliente.waitForLoadState('networkidle');
    const llamadasRest: string[] = [];
    paginaCliente.on('request', (request) => {
      const path = new URL(request.url()).pathname;
      if (/^\/api\/(productos|pedidos|reportes|comentarios)/.test(path)) {
        llamadasRest.push(path);
      }
    });
    await paginaCliente.goto('/');
    const producto = paginaCliente.locator('#productos-grid .product-card').first();
    await expect(producto).toBeVisible();
    await producto.locator('.btn-agregar').click();
    await paginaCliente.locator('#pedido-mesa').fill('4');
    await paginaCliente.locator('#pedido-cliente').fill('Cliente prueba');
    const respuestaPedido = paginaCliente.waitForResponse((response) =>
      response.url().endsWith('/graphql') &&
      response.request().postData()?.includes('CrearPedidoPublico') === true,
    );
    await paginaCliente.locator('#form-pedido button[type=submit]').click();
    const respuesta = await (await respuestaPedido).json() as {
      data?: { crearPedido?: { id: string; estado: string; total: number } };
      errors?: unknown[];
    };
    expect(respuesta.errors).toBeUndefined();
    const pedido = respuesta.data?.crearPedido;
    expect(pedido).toBeDefined();
    if (!pedido) throw new Error('La respuesta no contiene el pedido.');
    expect(pedido.estado).toBe('PENDIENTE');
    await expect(paginaCliente.locator('#pedido-feedback')).toContainText(`Pedido #${pedido.id}`);
    const consulta = await graphql<{ pedido: { id: string; estado: string; total: number } }>(
      paginaCliente.request,
      'query Pedido($id: ID!) { pedido(id: $id) { id estado total } }',
      { id: pedido.id },
    );
    expect(consulta.pedido).toEqual({
      id: pedido.id,
      estado: pedido.estado,
      total: pedido.total,
    });
    expect(llamadasRest).toEqual([]);

    const paginaBarista = await barista.newPage();
    await iniciarSesion(paginaBarista, 'barista', 'cafe123', '/barra.html');
    const tarjeta = paginaBarista.locator(`[data-cola-pedido="${pedido.id}"]`);
    await expect(tarjeta).toHaveAttribute('data-estado', 'PENDIENTE');
    await tarjeta.locator('[data-cola-accion]').click();
    await expect(tarjeta).toHaveAttribute('data-estado', 'EN_PREPARACION');
    await tarjeta.locator('[data-cola-accion]').click();
    await expect(tarjeta).toHaveCount(0);
    const final = await graphql<{ pedido: { estado: string; total: number } }>(
      paginaCliente.request,
      'query Pedido($id: ID!) { pedido(id: $id) { estado total } }',
      { id: pedido.id },
    );
    expect(final.pedido).toMatchObject({ estado: 'LISTO', total: pedido.total });
  } finally {
    await cliente.close();
    await barista.close();
  }
});

test('CA-2: el menú React muestra el total y permite consultar el estado', async ({ page }) => {
  const llamadasRest: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (/^\/api\/(productos|pedidos|reportes|comentarios)/.test(path)) {
      llamadasRest.push(path);
    }
  });
  await page.goto('/menu-react/?mesa=4');
  await page.getByLabel('Usuario').fill('cliente');
  await page.getByLabel('Contraseña').fill('cliente');
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  const muffin = page.locator('article').filter({ hasText: 'Muffin de chocolate' });
  await muffin.getByRole('button', { name: 'Agregar al carrito' }).click();
  const respuestaPedido = page.waitForResponse((response) =>
    response.url().endsWith('/graphql') &&
    response.request().postData()?.includes('CrearPedidoMenuTP3') === true,
  );
  await page.getByRole('button', { name: 'Confirmar pedido' }).click();
  const respuesta = await (await respuestaPedido).json() as {
    data?: { crearPedido?: { id: string; estado: string; total: number } };
    errors?: unknown[];
  };
  expect(respuesta.errors).toBeUndefined();
  const pedido = respuesta.data?.crearPedido;
  expect(pedido).toBeDefined();
  if (!pedido) throw new Error('La respuesta no contiene el pedido.');
  await expect(page.getByRole('heading', { name: `Pedido #${pedido.id}` })).toBeVisible();
  await expect(page.getByText(`Estado: ${pedido.estado}`)).toBeVisible();
  const total = new Intl.NumberFormat('es-AR', {
    style: 'currency', currency: 'ARS', maximumFractionDigits: 0,
  }).format(pedido.total);
  await expect(page.getByText(`Total: ${total}`, { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Actualizar estado' }).click();
  await expect(page.getByText(/Estado consultado correctamente/)).toBeVisible();
  expect(llamadasRest).toEqual([]);
});

test('CA-3: la pantalla de barra no habilita la cola a un cliente', async ({ page }) => {
  await iniciarSesion(page, 'cliente', 'cliente', '/barra.html');
  await expect(page.locator('#tab-cola-barra')).toBeHidden();
  await expect(page.locator('[data-panel="cola-barra"]')).not.toHaveClass(/is-active/);
  const respuesta = await page.request.post('/graphql', {
    data: { query: 'query Cola { colaBarra { id } }' },
  });
  const resultado = await respuesta.json() as {
    errors?: Array<{ extensions?: { code?: string } }>;
  };
  expect(resultado.errors?.[0]?.extensions?.code).toBe('FORBIDDEN');
});

test('CA-4: un rechazo real conserva el carrito y los datos del cliente', async ({ page }) => {
  await iniciarSesion(page, 'cliente', 'cliente');
  await page.goto('/');
  await page.locator('#productos-grid .btn-agregar').first().click();
  await page.locator('#pedido-mesa').fill('9999');
  await page.locator('#pedido-cliente').fill('Cliente prueba');
  const carrito = await page.locator('#carrito').innerText();
  const carritoGuardado = await page.evaluate(() => localStorage.getItem('origen.carrito'));
  await page.locator('#form-pedido button[type=submit]').click();
  await expect(page.locator('#pedido-feedback')).toContainText('No pudimos enviar el pedido');
  expect(await page.locator('#carrito').innerText()).toBe(carrito);
  expect(await page.evaluate(() => localStorage.getItem('origen.carrito'))).toBe(carritoGuardado);
  await expect(page.locator('#pedido-mesa')).toHaveValue('9999');
  await expect(page.locator('#pedido-cliente')).toHaveValue('Cliente prueba');
});
