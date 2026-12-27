
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

describe('Frontend público - CA-1: Operaciones centralizadas', () => {
  it('utiliza consultar con operaciones nombradas, variables y CSRF en mutaciones', async () => {
    const rutaCliente = path.resolve(
      process.cwd(),
      'src/public/js/graphql.js',
    );

    expect(existsSync(rutaCliente)).toBe(true);

    const codigo = readFileSync(rutaCliente, 'utf8');
    const ventana: {
      consultar?: (
        operacion: string,
        variables: Record<string, unknown>,
      ) => Promise<unknown>;
    } = {};

    const token = 'a'.repeat(64);

    const fetchMock = vi.fn(async (
      url: string,
      opciones?: {
        method?: string;
        headers?: Record<string, string>;
        body?: string;
        cache?: string;
      },
    ) => {
      if (url === '/graphql' && JSON.parse(opciones?.body ?? '{}').query === 'query TokenCsrf { tokenCsrf }') {
        return {
          ok: true,
          status: 200,
          json: async () => ({ data: { tokenCsrf: token } }),
        };
      }

      return {
        ok: true,
        status: 200,
        json: async () => ({
          data: { resultado: 'ok' },
        }),
      };
    });

    vm.runInNewContext(codigo, {
      window: ventana,
      fetch: fetchMock,
      Headers,
      Promise,
    });

    expect(ventana.consultar).toBeTypeOf('function');

    const consultar = ventana.consultar!;

    const consulta = 'query Productos($limit: Int) { productos(limit: $limit) { id } }';
    const variablesConsulta = { limit: 5 };

    await consultar(consulta, variablesConsulta);

    const mutacion = 'mutation OperacionPrueba { __typename }';
    const variablesMutacion = { prueba: true };

    await consultar(mutacion, variablesMutacion);

    const llamadasGraphql = fetchMock.mock.calls.filter(
      ([url]) => url === '/graphql',
    );

    expect(llamadasGraphql).toHaveLength(3);

    expect(JSON.parse(llamadasGraphql[0][1]?.body ?? '{}')).toMatchObject({
      query: consulta,
      variables: variablesConsulta,
    });

    expect(JSON.parse(llamadasGraphql[1][1]?.body ?? '{}')).toMatchObject({
      query: 'query TokenCsrf { tokenCsrf }',
      variables: {},
    });

    expect(JSON.parse(llamadasGraphql[2][1]?.body ?? '{}')).toMatchObject({
      query: mutacion,
      variables: variablesMutacion,
    });

    expect(fetchMock).toHaveBeenCalledWith(
      '/graphql',
      expect.objectContaining({ cache: 'no-store' }),
    );
    expect(fetchMock.mock.calls.some(([url]) => url === '/api/csrf-token')).toBe(false);

    const cabeceras = new Headers(llamadasGraphql[2][1]?.headers);

    expect(cabeceras.get('X-CSRF-Token')).toBe(token);
  });
});

describe('Frontend público - CA-2: Cliente único', () => {
  it('no realiza solicitudes HTTP propias y utiliza el cliente GraphQL central', () => {
    const rutaApp = path.resolve(
      process.cwd(),
      'src/public/js/app.js',
    );

    const codigo = readFileSync(rutaApp, 'utf8');

    expect(codigo).not.toMatch(/\bfetch\s*\(/);
    expect(codigo).not.toMatch(/\bXMLHttpRequest\b/);
    expect(codigo).not.toMatch(/\bapi\s*\(/);
    expect(codigo).not.toMatch(/\bpostJSON\s*\(/);
    expect(codigo).toMatch(/window\.consultar\s*\(/);
  });
});

describe('Frontend público - CA-3: Catálogo y filtros', () => {
  it('consulta productos mediante GraphQL con los filtros compatibles con el SDL', () => {
    const rutaApp = path.resolve(
      process.cwd(),
      'src/public/js/app.js',
    );

    const codigo = readFileSync(rutaApp, 'utf8');

    expect(codigo).toContain('query ProductosPublicos');
    expect(codigo).toMatch(/productos\s*\(\s*filtro:\s*\$filtro\s*\)/);
    expect(codigo).toContain('FiltroProductos');

    expect(codigo).toContain("espresso: 'EXPRESO'");
    expect(codigo).toContain("filtrado: 'FILTRADO'");
    expect(codigo).toContain("pasteleria: 'PASTELERIA'");

    expect(codigo).toContain('filtro.origen = estado.variedad');
    expect(codigo).toContain('filtro.texto = estado.q');

    expect(codigo).toContain('window.consultar(consulta, { filtro: filtro })');
  });
});

describe('Frontend público - CA-4: Estados del catálogo', () => {
  it('diferencia un catálogo vacío de un error de consulta', () => {
    const rutaApp = path.resolve(
      process.cwd(),
      'src/public/js/app.js',
    );

    const codigo = readFileSync(rutaApp, 'utf8');

    const inicio = codigo.indexOf('async function cargarProductos()');
    const fin = codigo.indexOf('function renderProductos(', inicio);

    expect(inicio).toBeGreaterThanOrEqual(0);
    expect(fin).toBeGreaterThan(inicio);

    const cargarProductos = codigo.slice(inicio, fin);

    expect(cargarProductos).toContain('renderProductos(productos)');
    expect(cargarProductos).toContain('renderErrorProductos(');
    expect(cargarProductos).not.toContain('renderProductos([])');
  });
});

describe('Frontend público - CA-5: Carrito y persistencia', () => {
  it('permite gestionar productos, calcular importes y persistir el carrito', () => {
    const rutaApp = path.resolve(
      process.cwd(),
      'src/public/js/app.js',
    );

    const codigo = readFileSync(rutaApp, 'utf8');

    expect(codigo).toContain('var CARRITO_KEY = "origen.carrito"');

    expect(codigo).toContain('function guardarCarrito()');
    expect(codigo).toContain('localStorage.setItem(CARRITO_KEY');
    expect(codigo).toContain('function cargarCarrito()');
    expect(codigo).toContain('localStorage.getItem(CARRITO_KEY)');

    expect(codigo).toContain('function agregarAlCarrito(');
    expect(codigo).toContain('function cambiarCantidad(');
    expect(codigo).toContain('function quitarDelCarrito(');
    expect(codigo).toContain('function renderCarrito(');

    expect(codigo).toContain('item.precio * item.cantidad');
    expect(codigo).toContain('total += subtotal');
  });
});

describe('Frontend público - CA-6: Creación de pedidos', () => {
  it('envía pedidos mediante crearPedido con mesa e ítems y muestra confirmación', () => {
    const rutaApp = path.resolve(
      process.cwd(),
      'src/public/js/app.js',
    );

    const codigo = readFileSync(rutaApp, 'utf8');

    const inicio = codigo.indexOf('async function enviarPedido(');
    const fin = codigo.indexOf('async function enviarReseña(', inicio);

    expect(inicio).toBeGreaterThanOrEqual(0);
    expect(fin).toBeGreaterThan(inicio);

    const enviarPedido = codigo.slice(inicio, fin);

    expect(enviarPedido).toContain('mutation CrearPedidoPublico');
    expect(enviarPedido).toContain('crearPedido(input: $input)');
    expect(enviarPedido).toContain('mesaId: mesaId');
    expect(enviarPedido).toContain('productoId: item.id');
    expect(enviarPedido).toContain('cantidad: item.cantidad');
    expect(enviarPedido).toContain('window.consultar(consulta, { input: input })');
    expect(enviarPedido).toContain('pedido.id');
    expect(enviarPedido).toContain('pedido.total');
    expect(enviarPedido).toContain('¡Pedido #');
  });
});

describe('Frontend público - CA-7: Validación y conservación del carrito', () => {
  it('bloquea pedidos vacíos y conserva el carrito si falla el envío', () => {
    const rutaApp = path.resolve(
      process.cwd(),
      'src/public/js/app.js',
    );

    const codigo = readFileSync(rutaApp, 'utf8');

    const inicio = codigo.indexOf('async function enviarPedido(');
    const fin = codigo.indexOf('async function enviarReseña(', inicio);

    expect(inicio).toBeGreaterThanOrEqual(0);
    expect(fin).toBeGreaterThan(inicio);

    const enviarPedido = codigo.slice(inicio, fin);

    expect(enviarPedido).toContain('estado.carrito.length === 0');
    expect(enviarPedido).toContain('return;');

    expect(enviarPedido).toContain('catch (error)');
    expect(enviarPedido).toContain('estado.carrito = []');

    const posicionCatch = enviarPedido.indexOf('catch (error)');
    const limpiezaCarrito = enviarPedido.indexOf(
      'estado.carrito = []',
      posicionCatch,
    );

    expect(limpiezaCarrito).toBe(-1);
  });
});

describe('Frontend público - CA-8: Finalización del pedido', () => {
  it('vacía el carrito y actualiza localStorage después de un pedido exitoso', () => {
    const rutaApp = path.resolve(
      process.cwd(),
      'src/public/js/app.js',
    );

    const codigo = readFileSync(rutaApp, 'utf8');

    const inicio = codigo.indexOf('async function enviarPedido(');
    const fin = codigo.indexOf('async function enviarReseña(', inicio);

    const enviarPedido = codigo.slice(inicio, fin);

    expect(enviarPedido).toContain('estado.carrito = []');
    expect(enviarPedido).toContain('guardarCarrito()');
    expect(enviarPedido).toContain('renderCarrito()');
    expect(enviarPedido).toContain('$("#form-pedido").reset()');

    const posicionTry = enviarPedido.indexOf('try {');
    const posicionCatch = enviarPedido.indexOf('catch (error)');

    const exito = enviarPedido.slice(posicionTry, posicionCatch);

    expect(exito).toContain('estado.carrito = []');
    expect(exito).toContain('guardarCarrito()');
    expect(exito).toContain('renderCarrito()');
  });
});

describe('Frontend público - CA-9: Consulta pública de reseñas', () => {
  it('consulta reseñas con GraphQL y muestra contenido de forma segura', () => {
    const rutaApp = path.resolve(
      process.cwd(),
      'src/public/js/app.js',
    );

    const codigo = readFileSync(rutaApp, 'utf8');

    const inicio = codigo.indexOf('function cargarReseñas()');
    const fin = codigo.indexOf('async function enviarReseña(', inicio);

    expect(inicio).toBeGreaterThanOrEqual(0);
    expect(fin).toBeGreaterThan(inicio);

    const cargarReseñas = codigo.slice(inicio, fin);

    expect(cargarReseñas).toContain('query ResenasPublicas');
    expect(cargarReseñas).toContain('resenas {');
    expect(cargarReseñas).toContain('autor');
    expect(cargarReseñas).toContain('texto');
    expect(cargarReseñas).toContain('puntaje');

    expect(cargarReseñas).toContain(
      'Todavía no hay reseñas. ¡Sé el primero!',
    );

    expect(cargarReseñas).toContain('autor.textContent = c.autor');
    expect(cargarReseñas).toContain('texto.textContent = c.texto');
    expect(cargarReseñas).not.toContain('innerHTML');
  });
});

describe('Frontend público - CA-10: Publicación de reseñas', () => {
  it('publica reseñas mediante GraphQL sin enviar el autor', () => {
    const rutaApp = path.resolve(
      process.cwd(),
      'src/public/js/app.js',
    );

    const codigo = readFileSync(rutaApp, 'utf8');

    const inicio = codigo.indexOf('async function enviarReseña(');
    const fin = codigo.indexOf('function init()', inicio);

    expect(inicio).toBeGreaterThanOrEqual(0);
    expect(fin).toBeGreaterThan(inicio);

    const enviarReseña = codigo.slice(inicio, fin);

    expect(enviarReseña).toContain('mutation CrearResenaPublica');
    expect(enviarReseña).toContain('crearResena(texto: $texto, puntaje: $puntaje)');
    expect(enviarReseña).toContain('texto: texto');
    expect(enviarReseña).toContain('puntaje: puntaje');
    expect(enviarReseña).toContain('window.consultar(consulta');

    expect(enviarReseña).not.toContain('autor:');
    expect(enviarReseña).not.toContain('resena-autor');
  });
});

describe('Frontend público - CA-11: Conservación del formulario ante error', () => {
  it('muestra el error y conserva los datos si falla la publicación', () => {
    const codigo = readFileSync(
      path.join(process.cwd(), 'src/public/js/app.js'),
      'utf-8',
    );

    const inicio = codigo.indexOf('async function enviarReseña(');
    const fin = codigo.indexOf('function init()', inicio);

    expect(inicio).toBeGreaterThanOrEqual(0);
    expect(fin).toBeGreaterThan(inicio);

    const funcion = codigo.slice(inicio, fin);
    const posicionTry = funcion.indexOf('try {');
    const posicionCatch = funcion.indexOf('catch (error)');

    expect(posicionTry).toBeGreaterThanOrEqual(0);
    expect(posicionCatch).toBeGreaterThan(posicionTry);

    const exito = funcion.slice(posicionTry, posicionCatch);
    const error = funcion.slice(posicionCatch);

    expect(exito).toContain('feedback.className = "form-feedback is-ok"');
    expect(exito).toContain('$("#form-resena").reset()');

    expect(error).toContain('feedback.className = "form-feedback is-error"');
    expect(error).toContain('No se pudo publicar:');
    expect(error).not.toContain('$("#form-resena").reset()');
    expect(error).not.toContain('cargarReseñas()');
  });
});

describe('Frontend público - CA-12: Manejo de errores GraphQL', () => {
  const codigo = readFileSync(
    path.join(process.cwd(), 'src/public/js/graphql.js'),
    'utf-8',
  );

  function crearCliente(fetchMock: ReturnType<typeof vi.fn>) {
    const contexto = {
      window: {} as { consultar?: (operacion: string) => Promise<unknown> },
      fetch: fetchMock,
    };

    vm.runInNewContext(codigo, contexto);

    return contexto.window.consultar!;
  }

  it('detecta errores GraphQL aunque la respuesta HTTP sea 200', async () => {
    const consultar = crearCliente(
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          errors: [{ message: 'Error de validación GraphQL' }],
        }),
      }),
    );

    await expect(consultar('query { productos { id } }'))
      .rejects.toThrow('Error de validación GraphQL');
  });

  it('informa cuando el servidor responde con un error HTTP', async () => {
    const consultar = crearCliente(
      vi.fn().mockResolvedValue({
        ok: false,
        json: async () => ({}),
      }),
    );

    await expect(consultar('query { productos { id } }'))
      .rejects.toThrow('No se pudo completar la operación.');
  });

  it('informa cuando no puede conectarse con el servidor', async () => {
    const consultar = crearCliente(
      vi.fn().mockRejectedValue(new Error('Network error')),
    );

    await expect(consultar('query { productos { id } }'))
      .rejects.toThrow('No se pudo conectar con el servidor.');
  });

  it('informa cuando el servidor devuelve una respuesta inválida', async () => {
    const consultar = crearCliente(
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => {
          throw new Error('JSON inválido');
        },
      }),
    );

    await expect(consultar('query { productos { id } }'))
      .rejects.toThrow('El servidor devolvió una respuesta no válida.');
  });

  it('informa cuando la respuesta no contiene datos GraphQL', async () => {
    const consultar = crearCliente(
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({}),
      }),
    );

    await expect(consultar('query { productos { id } }'))
      .rejects.toThrow('La respuesta GraphQL no contiene datos.');
  });
});

describe('Frontend público - CA-13: Conservación del estado y mensajes seguros', () => {
  const codigo = readFileSync(
    path.join(process.cwd(), 'src/public/js/app.js'),
    'utf-8',
  );

  it('conserva los filtros seleccionados cuando falla la carga del catálogo', () => {
    const inicio = codigo.indexOf('async function cargarProductos()');
    const fin = codigo.indexOf('function renderProductos(', inicio);
    const funcion = codigo.slice(inicio, fin);

    expect(funcion).toContain('catch (error)');
    expect(funcion).toContain('renderErrorProductos(');
    expect(funcion).not.toContain('estado.tipo = null');
    expect(funcion).not.toContain('estado.variedad = null');
    expect(funcion).not.toContain('estado.q = ""');
  });

  it('muestra errores de pedidos y reseñas como texto', () => {
    const inicioPedido = codigo.indexOf('async function enviarPedido(');
    const finPedido = codigo.indexOf('async function cargarReseñas(', inicioPedido);
    const pedido = codigo.slice(inicioPedido, finPedido);

    const inicioResena = codigo.indexOf('async function enviarReseña(');
    const finResena = codigo.indexOf('function init()', inicioResena);
    const resena = codigo.slice(inicioResena, finResena);

    expect(pedido).toContain('feedback.textContent');
    expect(resena).toContain('feedback.textContent');
    expect(pedido).not.toContain('feedback.innerHTML');
    expect(resena).not.toContain('feedback.innerHTML');
  });
});