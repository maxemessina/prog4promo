import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/services/usuarios.service', async (importOriginal) => ({
  ...await importOriginal<typeof import('../src/services/usuarios.service')>(),
  autenticar: vi.fn(),
}));
vi.mock('../src/services/pedidos-graphql.service', async (importOriginal) => ({
  ...await importOriginal<typeof import('../src/services/pedidos-graphql.service')>(),
  crearPedidoGraphql: vi.fn(),
}));

import app from '../src/app';
import { sesiones } from '../src/middleware/sesion';
import * as usuarios from '../src/services/usuarios.service';
import * as pedidos from '../src/services/pedidos-graphql.service';
import { cerrarSesion, crearPedido, iniciarSesion } from '../frontend/src/api/api';

describe('Menú React: sesión y pedido con el servidor GraphQL', () => {
  afterEach(() => {
    sesiones.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('CA-1: inicia sesión, crea un pedido y cierra sesión con CSRF válido', async () => {
    vi.mocked(usuarios.autenticar).mockResolvedValue({
      id: 1, username: 'cliente_prueba', nombre: 'Cliente',
      password: 'hash-de-prueba', rol: 'cliente', creado_en: new Date(),
    });
    vi.mocked(pedidos.crearPedidoGraphql).mockResolvedValue({
      id: 1, mesa_id: null, mesa_numero: null, mesa: null,
      cliente: 'cliente_prueba', estado: 'abierto', total: 100,
      creado_en: new Date(), items: [{
        id: 1, pedido_id: 1, producto_id: 1, cantidad: 1, precio_unitario: 100, subtotal: 100,
        producto: {
          id: 1, nombre: 'Muffin', tipo: 'pasteleria', variedad: null,
          tamano: null, gramos: null, precio_base: 100, precio_por_gramo: 0,
          descripcion: '', activo: true, precio: 100,
        },
      }],
    });

    const agente = request.agent(app);
    const fetch = async (
      url: string,
      opciones?: { headers?: Record<string, string>; body?: string },
    ) => {
      const respuesta = url === '/api/csrf-token'
        ? await agente.get(url)
        : await agente.post(url)
          .set(opciones?.headers ?? {})
          .send(JSON.parse(opciones?.body ?? '{}'));
      return {
        ok: respuesta.status >= 200 && respuesta.status < 300,
        json: async () => respuesta.body,
      };
    };
    const ventana = {};
    vm.runInNewContext(
      readFileSync(path.join(process.cwd(), 'src/public/js/graphql.js'), 'utf8'),
      { window: ventana, fetch },
    );
    vi.stubGlobal('window', ventana);

    await expect(iniciarSesion('cliente_prueba', 'clave')).resolves.toMatchObject({
      usuario: 'cliente_prueba',
    });
    await expect(crearPedido(undefined, [{ productoId: 1, cantidad: 1 }]))
      .resolves.toMatchObject({ id: 1, total: 100 });
    await expect(cerrarSesion()).resolves.toBe(true);
    expect(sesiones.size).toBe(0);
    expect(pedidos.crearPedidoGraphql).toHaveBeenCalledOnce();
  });
});
