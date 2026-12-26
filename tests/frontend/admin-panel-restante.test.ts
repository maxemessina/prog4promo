// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { afterEach, describe, expect, it, vi } from 'vitest';

type Modo = 'exito' | 'error' | 'falso';
type Opciones = { body?: string; method?: string; headers?: HeadersInit };
type Operacion = { query: string; variables: Record<string, unknown> };
type Respuesta = { ok: boolean; status: number; json: () => Promise<object> };

function respuesta(datos: object): Respuesta {
  return { ok: true, status: 200, json: async () => datos };
}

function leerOperacion(body: string | undefined): Operacion {
  const valor: unknown = JSON.parse(body ?? '{}');
  if (!valor || typeof valor !== 'object' || !('query' in valor) || typeof valor.query !== 'string') {
    throw new Error('Solicitud GraphQL invalida');
  }
  const variables = 'variables' in valor && valor.variables && typeof valor.variables === 'object'
    ? Object.fromEntries(Object.entries(valor.variables))
    : {};
  return { query: valor.query, variables };
}

async function prepararPanel(opciones: {
  password?: Modo;
  producto?: Modo;
  ventas?: Modo;
  diagnostico?: Modo;
  resumen?: Modo;
  facturado?: string;
  ticketPromedio?: string;
  responderVentas?: (variables: Record<string, unknown>) => Promise<Respuesta>;
  tokenCsrf?: 'exito' | 'error';
} = {}) {
  const raiz = process.cwd();
  const html = readFileSync(path.join(raiz, 'src', 'public', 'admin.html'), 'utf8');
  const documento = new DOMParser().parseFromString(html, 'text/html');
  document.body.replaceChildren(...Array.from(documento.body.children).filter((hijo) => hijo.tagName !== 'SCRIPT'));
  vi.spyOn(document, 'readyState', 'get').mockReturnValue('complete');

  const operaciones: Operacion[] = [];
  const productos = Array.from({ length: 25 }, (_, indice) => ({
    id: String(indice + 1), nombre: `Cafe ${indice + 1}`, tipo: 'EXPRESO',
    variedad: 'Brasil', tamanio: 'Mediano', gramosCafe: indice + 1,
    precioBase: '2500.00', precioPorGramo: '10.00',
    descripcion: `Descripcion ${indice + 1}`, precio: 2510 + indice * 10,
  }));
  const ventas = productos.map((producto) => ({
    productoId: producto.id, variedad: 'Brasil', nombre: producto.nombre,
    unidades: '1', total: '100.00',
  }));
  ventas[24].nombre = '<img src=x onerror=alert(1)> Cafe final';

  const fetch = vi.fn(async (url: string, opcionesFetch?: Opciones): Promise<Respuesta> => {
    if (url === '/api/csrf-token') return respuesta({ token: 'token-de-prueba' });
    if (url === '/api/admin/imagenes') return respuesta({ url: '/uploads/prueba.png' });
    if (url !== '/graphql') {
      return respuesta({
        token: 'token-de-prueba', facturado: 0, pedidos: 0,
        promedio: 0, producto: null, cantidadVendida: {}, ventas: [],
      });
    }
    const operacion = leerOperacion(opcionesFetch?.body);
    operaciones.push(operacion);
    const { query, variables } = operacion;
    if (query.includes('tokenCsrf')) {
      if (opciones.tokenCsrf === 'error') return respuesta({ errors: [{ message: 'No se pudo obtener el token.' }] });
      return respuesta({ data: { tokenCsrf: 'token-graphql-prueba' } });
    }
    if (query.includes('query Yo')) return respuesta({ data: { yo: { id: '1', usuario: 'admin', rol: 'ADMIN' } } });
    if (query.includes('cambiarMiContrasena')) {
      if (opciones.password === 'error') return respuesta({ errors: [{ message: 'Cambio rechazado' }] });
      return respuesta({ data: { cambiarMiContrasena: opciones.password !== 'falso' } });
    }
    if (query.includes('crearProductoAdmin') || query.includes('actualizarProductoAdmin')) {
      if (opciones.producto === 'error') return respuesta({ errors: [{ message: 'Producto rechazado' }] });
      return respuesta({ data: { crearProductoAdmin: productos[0], actualizarProductoAdmin: productos[0] } });
    }
    if (query.includes('productosAdmin')) {
      const inicio = variables.despuesId ? Number(variables.despuesId) : 0;
      return respuesta({ data: { productosAdmin: productos.slice(inicio, inicio + 20) } });
    }
    if (query.includes('ventasVariedadAdmin')) {
      if (opciones.responderVentas) return opciones.responderVentas(variables);
      if (opciones.ventas === 'error') return respuesta({ errors: [{ message: 'Reporte rechazado' }] });
      const inicio = variables.despuesProductoId ? Number(variables.despuesProductoId) : 0;
      return respuesta({ data: { ventasVariedadAdmin: ventas.slice(inicio, inicio + 20) } });
    }
    if (query.includes('resumenVentasAdmin')) {
      if (opciones.resumen === 'error') return respuesta({ errors: [{ message: 'Resumen rechazado' }] });
      return respuesta({ data: { resumenVentasAdmin: {
        facturado: opciones.facturado ?? '2900.00', pedidos: '2',
        ticketPromedio: opciones.ticketPromedio ?? '1450.00',
        masVendido: null, cantidadPorTipo: [],
      } } });
    }
    if (query.includes('diagnosticoAdmin')) {
      if (opciones.diagnostico === 'error') return respuesta({ errors: [{ message: 'Diagnostico rechazado' }] });
      return respuesta({ data: { diagnosticoAdmin: { mensaje: 'Estado general', version: '1.0.0' } } });
    }
    if (query.includes('query Pedidos')) return respuesta({ data: { pedidos: [] } });
    if (query.includes('query Productos')) return respuesta({ data: { productos: [] } });
    if (query.includes('query Usuarios')) return respuesta({ data: { usuarios: [] } });
    if (query.includes('ColaBarra')) return respuesta({ data: { colaBarra: [] } });
    return respuesta({ errors: [{ message: 'Operacion no prevista en la prueba' }] });
  });

  const ventana = { location: { search: '', pathname: '/admin.html' } };
  const contexto = {
    window: ventana, document, fetch, Headers, FileReader, Promise, URLSearchParams, console,
    setTimeout, clearTimeout, setInterval: vi.fn(() => 1), clearInterval: vi.fn(),
    alert: vi.fn(), confirm: vi.fn(() => false),
  };
  const cliente = readFileSync(path.join(raiz, 'src', 'public', 'js', 'graphql.js'), 'utf8');
  const panel = readFileSync(path.join(raiz, 'src', 'public', 'js', 'admin.js'), 'utf8');
  vm.runInNewContext(cliente, contexto);
  vm.runInNewContext(panel, contexto);
  await vi.waitFor(() => expect(document.querySelector('#vista-panel')?.hasAttribute('hidden')).toBe(false));
  await new Promise((resolver) => setTimeout(resolver, 0));
  return { operaciones, fetch };
}

function input(selector: string): HTMLInputElement {
  const elemento = document.querySelector(selector);
  if (!(elemento instanceof HTMLInputElement)) throw new Error(`No existe el input ${selector}`);
  return elemento;
}

function enviar(selector: string) {
  const formulario = document.querySelector(selector);
  if (!(formulario instanceof HTMLFormElement)) throw new Error(`No existe el formulario ${selector}`);
  formulario.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
}

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe('TFGCO-17 CA-11: resultados del panel con GraphQL', () => {
  it('cambia la contrasena propia y limpia el campo solo tras true', async () => {
    const { operaciones, fetch } = await prepararPanel();
    input('#nueva-password').value = 'clave-nueva-de-prueba';
    enviar('#form-password');
    await vi.waitFor(() => expect(document.querySelector('#password-feedback')?.classList.contains('is-ok')).toBe(true));
    const cambio = operaciones.find((operacion) => operacion.query.includes('cambiarMiContrasena'));
    expect(cambio?.variables).toEqual({ nueva: 'clave-nueva-de-prueba' });
    expect(cambio?.query).toMatch(/^\s*mutation\s+\w+/);
    expect(input('#nueva-password').value).toBe('');
    expect(fetch.mock.calls.some(([url]) => url === '/api/admin/cambiar-contrasena')).toBe(false);
  });

  it.each(['error', 'falso'] as const)('conserva la contrasena y muestra error ante %s', async (password) => {
    const { operaciones } = await prepararPanel({ password });
    input('#nueva-password').value = 'clave-conservada';
    enviar('#form-password');
    await vi.waitFor(() => expect(document.querySelector('#password-feedback')?.classList.contains('is-error')).toBe(true));
    expect(operaciones.some((operacion) => operacion.query.includes('cambiarMiContrasena'))).toBe(true);
    expect(input('#nueva-password').value).toBe('clave-conservada');
  });

  it('consulta diagnostico administrativo con GraphQL y muestra la informacion general', async () => {
    const { operaciones } = await prepararPanel();
    document.querySelector<HTMLButtonElement>('#btn-diagnostico')?.click();
    await vi.waitFor(() => expect(document.querySelector('#salida-diagnostico')?.textContent).toContain('Estado general'));
    expect(operaciones.some((operacion) => operacion.query.includes('diagnosticoAdmin'))).toBe(true);
  });

  it('muestra el error GraphQL de diagnostico en vez de anunciar exito', async () => {
    const { operaciones } = await prepararPanel({ diagnostico: 'error' });
    document.querySelector<HTMLButtonElement>('#btn-diagnostico')?.click();
    await vi.waitFor(() => expect(document.querySelector('#salida-diagnostico')?.textContent).toContain('Diagnostico rechazado'));
    expect(operaciones.some((operacion) => operacion.query.includes('diagnosticoAdmin'))).toBe(true);
  });

  it('carga los indicadores del resumen y reportes mediante GraphQL', async () => {
    const { operaciones, fetch } = await prepararPanel();
    await vi.waitFor(() => {
      expect(document.querySelector('#kpis')?.textContent).toContain('2');
      expect(document.querySelector('#kpis-reportes')?.textContent).toContain('2');
    });
    expect(operaciones.some((operacion) => operacion.query.includes('resumenVentasAdmin'))).toBe(true);
    expect(fetch.mock.calls.some(([url]) => url.startsWith('/api/reportes/'))).toBe(false);
  });

  it('representa importes grandes sin perder centavos', async () => {
    await prepararPanel({ facturado: '9007199254740993.01', ticketPromedio: '1.2345678901234567' });
    await vi.waitFor(() => {
      expect(document.querySelector('#kpis')?.textContent).toContain('9.007.199.254.740.993,01');
      expect(document.querySelector('#kpis-reportes')?.textContent).toContain('9.007.199.254.740.993,01');
      expect(document.querySelector('#kpis-reportes')?.textContent).toContain('1,2345678901234567');
    });
  });

  it('muestra errores del resumen en lugar de cifras ficticias', async () => {
    await prepararPanel({ resumen: 'error' });
    await vi.waitFor(() => {
      expect(document.querySelector('#kpis')?.textContent).toContain('Resumen rechazado');
      expect(document.querySelector('#kpis-reportes')?.textContent).toContain('Resumen rechazado');
    });
  });

  it('rechaza importes invalidos en vez de mostrarlos como cero', async () => {
    await prepararPanel({ facturado: 'invalido' });
    await vi.waitFor(() => {
      expect(document.querySelector('#kpis')?.textContent).toContain('importe recibido no es válido');
      expect(document.querySelector('#kpis-reportes')?.textContent).toContain('importe recibido no es válido');
    });
  });

  it('pagina todas las ventas y muestra texto no interpretado como HTML', async () => {
    const { operaciones, fetch } = await prepararPanel();
    input('#reporte-variedad').value = 'Brasil';
    document.querySelector<HTMLButtonElement>('#btn-reporte-variedad')?.click();
    await vi.waitFor(() => expect(document.querySelectorAll('#tabla-ventas tbody tr')).toHaveLength(25));
    const consultas = operaciones.filter((operacion) => operacion.query.includes('ventasVariedadAdmin'));
    expect(consultas.slice(0, 2).map((operacion) => operacion.variables.variedad)).toEqual(['Brasil', 'Brasil']);
    expect(consultas[1].variables.despuesProductoId).toBe('20');
    expect(document.querySelector('#tabla-ventas')?.textContent).toContain('<img src=x onerror=alert(1)> Cafe final');
    expect(document.querySelector('#tabla-ventas img')).toBeNull();
    expect(fetch.mock.calls.some(([url]) => url.startsWith('/api/reportes/ventas-por-variedad'))).toBe(false);
  });

  it('muestra un error de ventas GraphQL sin anunciar exito', async () => {
    const { operaciones } = await prepararPanel({ ventas: 'error' });
    input('#reporte-variedad').value = 'Brasil';
    document.querySelector<HTMLButtonElement>('#btn-reporte-variedad')?.click();
    await vi.waitFor(() => expect(document.querySelector('#reporte-feedback')?.classList.contains('is-error')).toBe(true));
    expect(operaciones.some((operacion) => operacion.query.includes('ventasVariedadAdmin'))).toBe(true);
    expect(document.querySelector('#reporte-feedback')?.textContent).toContain('Reporte rechazado');
  });

  it('no presenta como exitoso el reporte anterior si falla una nueva consulta', async () => {
    const modos: { ventas: Modo } = { ventas: 'exito' };
    const { operaciones } = await prepararPanel(modos);
    input('#reporte-variedad').value = 'Brasil';
    document.querySelector<HTMLButtonElement>('#btn-reporte-variedad')?.click();
    await vi.waitFor(() => expect(document.querySelectorAll('#tabla-ventas tbody tr')).toHaveLength(25));
    modos.ventas = 'error';
    input('#reporte-variedad').value = 'Colombia';
    document.querySelector<HTMLButtonElement>('#btn-reporte-variedad')?.click();
    await vi.waitFor(() => expect(document.querySelector('#reporte-feedback')?.classList.contains('is-error')).toBe(true));
    expect(document.querySelector('#reporte-feedback')?.textContent).toContain('Reporte rechazado');
    expect(operaciones.filter((operacion) => operacion.query.includes('ventasVariedadAdmin')).at(-1)?.variables.variedad)
      .toBe('Colombia');
  });

  it('descarta el resultado tardio de una consulta anterior', async () => {
    let liberarAnterior: (valor: Respuesta) => void = () => { throw new Error('Consulta anterior no iniciada'); };
    const anterior = new Promise<Respuesta>((resolver) => { liberarAnterior = resolver; });
    await prepararPanel({
      responderVentas: async (variables) => variables.variedad === 'Brasil'
        ? anterior
        : respuesta({ data: { ventasVariedadAdmin: [{
          productoId: '2', variedad: 'Colombia', nombre: 'Nuevo', unidades: '1', total: '12.00',
        }] } }),
    });
    input('#reporte-variedad').value = 'Brasil';
    document.querySelector<HTMLButtonElement>('#btn-reporte-variedad')?.click();
    input('#reporte-variedad').value = 'Colombia';
    document.querySelector<HTMLButtonElement>('#btn-reporte-variedad')?.click();
    await vi.waitFor(() => expect(document.querySelector('#tabla-ventas')?.textContent).toContain('Nuevo'));
    liberarAnterior(respuesta({ data: { ventasVariedadAdmin: [{
      productoId: '1', variedad: 'Brasil', nombre: 'Anterior', unidades: '1', total: '10.00',
    }] } }));
    await new Promise((resolver) => setTimeout(resolver, 0));
    expect(document.querySelector('#tabla-ventas')?.textContent).toContain('Nuevo');
    expect(document.querySelector('#tabla-ventas')?.textContent).not.toContain('Anterior');
  });

  it('no muestra resultados parciales si falla una pagina posterior', async () => {
    await prepararPanel({
      responderVentas: async (variables) => variables.despuesProductoId
        ? respuesta({ errors: [{ message: 'Segunda pagina rechazada' }] })
        : respuesta({ data: { ventasVariedadAdmin: Array.from({ length: 20 }, (_, indice) => ({
          productoId: String(indice + 1), variedad: 'Brasil', nombre: `Cafe ${indice + 1}`,
          unidades: '1', total: '100.00',
        })) } }),
    });
    input('#reporte-variedad').value = 'Brasil';
    document.querySelector<HTMLButtonElement>('#btn-reporte-variedad')?.click();
    await vi.waitFor(() => expect(document.querySelector('#reporte-feedback')?.textContent).toContain('Segunda pagina rechazada'));
    expect(document.querySelector('#tabla-ventas')?.textContent).toBe('');
    expect(document.querySelector('#reporte-feedback')?.classList.contains('is-error')).toBe(true);
  });
});

describe('TFGCO-17 CA-14 y CA-16: bootstrap CSRF para subir imagenes', () => {
  function seleccionarImagen() {
    const base64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const bytes = Uint8Array.from(atob(base64), (caracter) => caracter.charCodeAt(0));
    const archivo = new File([bytes], 'prueba.png', { type: 'image/png' });
    Object.defineProperty(input('#archivo-subida'), 'files', { configurable: true, value: [archivo] });
  }

  it('obtiene el token por GraphQL y lo envia a la subida REST', async () => {
    const { fetch, operaciones } = await prepararPanel({ tokenCsrf: 'exito' });
    seleccionarImagen();
    enviar('#form-upload');
    await vi.waitFor(() => expect(document.querySelector('#upload-feedback')?.classList.contains('is-ok')).toBe(true));
    const subida = fetch.mock.calls.find(([url]) => url === '/api/admin/imagenes');
    expect(operaciones.some((operacion) => operacion.query.includes('tokenCsrf'))).toBe(true);
    expect(new Headers(subida?.[1]?.headers).get('X-CSRF-Token')).toBe('token-graphql-prueba');
    expect(fetch.mock.calls.some(([url]) => url === '/api/csrf-token')).toBe(false);
  });

  it('no envia la imagen y muestra error si falla la obtencion del token', async () => {
    const { fetch, operaciones } = await prepararPanel({ tokenCsrf: 'error' });
    seleccionarImagen();
    enviar('#form-upload');
    await vi.waitFor(() => expect(document.querySelector('#upload-feedback')?.classList.contains('is-error')).toBe(true));
    expect(operaciones.some((operacion) => operacion.query.includes('tokenCsrf'))).toBe(true);
    expect(fetch.mock.calls.some(([url]) => url === '/api/admin/imagenes')).toBe(false);
    expect(fetch.mock.calls.some(([url]) => url === '/api/csrf-token')).toBe(false);
  });
});

describe('TFGCO-17 CA-3 y CA-11: productos del panel', () => {
  it('pagina productos y carga todos los campos del seleccionado para editar', async () => {
    const { operaciones } = await prepararPanel();
    await vi.waitFor(() => expect(document.querySelectorAll('#tabla-productos tbody tr')).toHaveLength(25));
    const consultas = operaciones.filter((operacion) => operacion.query.includes('productosAdmin'));
    expect(consultas[1].variables.despuesId).toBe('20');
    const fila = Array.from(document.querySelectorAll('#tabla-productos tbody tr'))
      .find((elemento) => elemento.textContent?.includes('Cafe 25'));
    const boton = Array.from(fila?.querySelectorAll('button') ?? [])
      .find((elemento) => /editar/i.test(elemento.textContent ?? ''));
    expect(boton).toBeDefined();
    boton?.click();
    expect(input('#producto-id').value).toBe('25');
    expect(input('#p-nombre').value).toBe('Cafe 25');
    expect(document.querySelector<HTMLSelectElement>('#p-tipo')?.value).toBe('espresso');
    expect(document.querySelector<HTMLSelectElement>('#p-variedad')?.value).toBe('Brasil');
    expect(document.querySelector<HTMLSelectElement>('#p-tamano')?.value).toBe('Mediano');
    expect(input('#p-gramos').value).toBe('25');
    expect(Number(input('#p-precio-base').value)).toBe(2500);
    expect(Number(input('#p-precio-gramo').value)).toBe(10);
    expect(document.querySelector<HTMLTextAreaElement>('#p-descripcion')?.value).toBe('Descripcion 25');
  });

  it('conserva el formulario si GraphQL devuelve errores con HTTP 200', async () => {
    const { operaciones } = await prepararPanel({ producto: 'error' });
    input('#p-nombre').value = 'Producto conservado';
    input('#p-precio-base').value = '2500.50';
    input('#p-precio-gramo').value = '0.50';
    input('#p-gramos').value = '1';
    enviar('#form-producto');
    await vi.waitFor(() => expect(document.querySelector('#producto-feedback')?.classList.contains('is-error')).toBe(true));
    const guardar = operaciones.find((operacion) => operacion.query.includes('crearProductoAdmin'));
    expect(guardar?.variables.input).toMatchObject({ nombre: 'Producto conservado', precioBase: '2500.50' });
    expect(input('#p-nombre').value).toBe('Producto conservado');
    expect(input('#p-precio-base').value).toBe('2500.50');
  });
});
