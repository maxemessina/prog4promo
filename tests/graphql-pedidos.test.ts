import request from 'supertest';
import { randomBytes } from 'node:crypto';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import app from '../src/app';
import { query } from '../src/db';
import { inicializarBase } from '../src/inicializar';
import { sesiones } from '../src/middleware/sesion';

describe('API GraphQL de pedidos', () => {
  let espressoId: string;
  let muffinId: string;
  let idSesion: string;
  let tokenCsrf: string;
  let pedidoId: number | null;
  let username: string;
  const pedidosCreados = new Set<number>();

  beforeAll(async () => {
    await inicializarBase();

    const espresso = await query<{ id: number }>(
      'SELECT id FROM productos WHERE nombre = $1 AND activo = true',
      ['Espresso Mediano Colombia'],
    );
    const muffin = await query<{ id: number }>(
      'SELECT id FROM productos WHERE nombre = $1 AND activo = true',
      ['Muffin de chocolate'],
    );

    if (!espresso.rows[0] || !muffin.rows[0]) {
      throw new Error('No se encontraron los productos necesarios para las pruebas');
    }

    espressoId = String(espresso.rows[0].id);
    muffinId = String(muffin.rows[0].id);
  });

  beforeEach(() => {
    idSesion = randomBytes(32).toString('hex');
    tokenCsrf = randomBytes(32).toString('hex');
    pedidoId = null;
    username = `graphql-pedido-${randomBytes(8).toString('hex')}`;
    pedidosCreados.clear();

    const ahora = Date.now();
    sesiones.set(idSesion, {
      usuario: {
        id: 1,
        username,
        rol: 'cliente',
        nombre: null,
      },
      creadaEn: ahora,
      expiraEn: ahora + 60_000,
      csrfToken: tokenCsrf,
    });
  });

  afterEach(async () => {
    try {
      for (const id of pedidosCreados) {
        await query('DELETE FROM pedido_items WHERE pedido_id = $1', [id]);
        await query('DELETE FROM pedidos WHERE id = $1', [id]);
      }

      await query(
        'DELETE FROM pedido_items WHERE pedido_id IN (SELECT id FROM pedidos WHERE cliente = $1)',
        [username],
      );
      await query('DELETE FROM pedidos WHERE cliente = $1', [username]);
    } finally {
      sesiones.delete(idSesion);
    }
  });

  const crearPedidoMutation = `
    mutation CrearPedido($input: NuevoPedidoInput!) {
      crearPedido(input: $input) {
        id
      }
    }
  `;

  async function enviarPedidoAutenticado(
    input: Record<string, unknown>,
    rol: 'cliente' | 'barista' | 'mozo' | 'admin' = 'cliente',
  ) {
    sesiones.set(idSesion, {
      usuario: {
        id: 1,
        username,
        rol,
        nombre: null,
      },
      creadaEn: Date.now(),
      expiraEn: Date.now() + 60_000,
      csrfToken: tokenCsrf,
    });

    return request(app)
      .post('/graphql')
      .set('Cookie', `sid=${idSesion}`)
      .set('X-CSRF-Token', tokenCsrf)
      .send({
        query: crearPedidoMutation,
        variables: { input },
      });
  }

  async function enviarCambioEstado(
    id: number,
    estado: 'PENDIENTE' | 'EN_PREPARACION' | 'LISTO' | 'ENTREGADO' | 'CANCELADO',
    rol: 'barista' | 'admin' | 'mozo' | 'cliente',
  ) {
    sesiones.set(idSesion, {
      usuario: {
        id: 1,
        username,
        rol,
        nombre: null,
      },
      creadaEn: Date.now(),
      expiraEn: Date.now() + 60_000,
      csrfToken: tokenCsrf,
    });

    return request(app)
      .post('/graphql')
      .set('Cookie', `sid=${idSesion}`)
      .set('X-CSRF-Token', tokenCsrf)
      .send({
        query: `
          mutation CambiarEstado($id: ID!, $estado: EstadoPedido!) {
            cambiarEstadoPedido(id: $id, estado: $estado) {
              id
              estado
              total
            }
          }
        `,
        variables: { id: String(id), estado },
      });
  }

  async function enviarConsultaAutenticada(
    document: string,
    variables: Record<string, unknown>,
    rol: 'cliente' | 'barista' | 'mozo' | 'admin',
  ) {
    sesiones.set(idSesion, {
      usuario: {
        id: 1,
        username,
        rol,
        nombre: null,
      },
      creadaEn: Date.now(),
      expiraEn: Date.now() + 60_000,
      csrfToken: tokenCsrf,
    });

    return request(app)
      .post('/graphql')
      .set('Cookie', `sid=${idSesion}`)
      .send({
        query: document,
        variables,
      });
  }

  async function crearPedidoDirecto(
    mesaId: number | null,
    estado = 'abierto',
    conItems = true,
  ): Promise<number> {
    const mesaTexto = mesaId === null ? null : String(mesaId);
    const pedidoResult = await query<{ id: number }>(
      `INSERT INTO pedidos (mesa_id, mesa, cliente, estado, total)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [mesaId, mesaTexto, username, estado, conItems ? 17220 : 0],
    );
    const id = pedidoResult.rows[0].id;
    pedidosCreados.add(id);

    if (conItems) {
      await query(
        `INSERT INTO pedido_items (pedido_id, producto_id, cantidad, precio_unitario)
         VALUES ($1, $2, 2, 7360), ($1, $3, 1, 2500)`,
        [id, Number(espressoId), Number(muffinId)],
      );
    }

    return id;
  }

  async function contarPedidosDePrueba(): Promise<number> {
    const { rows } = await query<{ cantidad: number }>(
      'SELECT COUNT(*)::int AS cantidad FROM pedidos WHERE cliente = $1',
      [username],
    );
    return rows[0]?.cantidad ?? 0;
  }

  function expectErrorCode(response: request.Response, code: string): void {
    expect(response.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          extensions: expect.objectContaining({ code }),
        }),
      ]),
    );
  }

  it('CA-1: crea un pedido válido y devuelve el total calculado', async () => {
    const response = await request(app)
      .post('/graphql')
      .set('Cookie', `sid=${idSesion}`)
      .set('X-CSRF-Token', tokenCsrf)
      .send({
        query: `
          mutation CrearPedido($input: NuevoPedidoInput!) {
            crearPedido(input: $input) {
              id
              estado
              total
              items {
                cantidad
                subtotal
                producto {
                  nombre
                }
              }
            }
          }
        `,
        variables: {
          input: {
            mesaId: 4,
            items: [
              { productoId: espressoId, cantidad: 2 },
              { productoId: muffinId, cantidad: 1 },
            ],
          },
        },
      });

    const pedidoCreado = response.body.data?.crearPedido;
    if (typeof pedidoCreado?.id === 'string' && /^\d+$/.test(pedidoCreado.id)) {
      pedidoId = Number(pedidoCreado.id);
      pedidosCreados.add(pedidoId);
    }

    expect(response.body.errors).toBeUndefined();
    expect(pedidoCreado).toBeDefined();
    expect(pedidoCreado).toMatchObject({ id: expect.any(String) });
    expect(pedidoId).toBeGreaterThan(0);
    expect(pedidoCreado).toMatchObject({
      estado: 'PENDIENTE',
      total: 17220,
    });
  });

  it('rechaza crear un pedido sin sesión autenticada', async () => {
    const agente = request.agent(app);
    const csrf = await agente.post('/graphql').send({ query: 'query TokenCsrf { tokenCsrf }' });

    expect(csrf.status).toBe(200);

    const response = await agente
      .post('/graphql')
      .set('X-CSRF-Token', csrf.body.data.tokenCsrf)
      .send({
        query: crearPedidoMutation,
        variables: {
          input: {
            mesaId: 4,
            items: [{ productoId: espressoId, cantidad: 1 }],
          },
        },
      });

    expectErrorCode(response, 'UNAUTHENTICATED');
    expect(await contarPedidosDePrueba()).toBe(0);
  });

  it('rechaza crear un pedido a un usuario barista', async () => {
    const response = await enviarPedidoAutenticado(
      {
        mesaId: 4,
        items: [{ productoId: espressoId, cantidad: 1 }],
      },
      'barista',
    );

    expectErrorCode(response, 'FORBIDDEN');
    expect(await contarPedidosDePrueba()).toBe(0);
  });

  it('rechaza una lista de ítems vacía', async () => {
    const response = await enviarPedidoAutenticado({
      mesaId: 4,
      items: [],
    });

    expectErrorCode(response, 'BAD_USER_INPUT');
    expect(await contarPedidosDePrueba()).toBe(0);
  });

  it('rechaza una cantidad fuera del rango permitido', async () => {
    const response = await enviarPedidoAutenticado({
      mesaId: 4,
      items: [{ productoId: espressoId, cantidad: 21 }],
    });

    expectErrorCode(response, 'BAD_USER_INPUT');
    expect(await contarPedidosDePrueba()).toBe(0);
  });

  it('rechaza una mesa inexistente', async () => {
    const response = await enviarPedidoAutenticado({
      mesaId: 2147483647,
      items: [{ productoId: espressoId, cantidad: 1 }],
    });

    expectErrorCode(response, 'BAD_USER_INPUT');
    expect(await contarPedidosDePrueba()).toBe(0);
  });

  it('rechaza un producto inexistente', async () => {
    const response = await enviarPedidoAutenticado({
      mesaId: 4,
      items: [{ productoId: '2147483647', cantidad: 1 }],
    });

    expectErrorCode(response, 'BAD_USER_INPUT');
    expect(await contarPedidosDePrueba()).toBe(0);
  });

  it('consulta públicamente un pedido existente con mesa e ítems', async () => {
    const id = await crearPedidoDirecto(4);

    const response = await request(app)
      .post('/graphql')
      .send({
        query: `
          query Pedido($id: ID!) {
            pedido(id: $id) {
              id
              estado
              total
              mesa { id numero }
              items {
                cantidad
                subtotal
                producto { id nombre }
              }
            }
          }
        `,
        variables: { id: String(id) },
      });

    expect(response.body.errors).toBeUndefined();
    expect(response.body.data.pedido).toMatchObject({
      id: String(id),
      estado: 'PENDIENTE',
      total: 17220,
      mesa: { id: '4', numero: 4 },
    });
    expect(response.body.data.pedido.items).toHaveLength(2);
  });

  it('conserva ítems, precios y mesa al consultar la relación y cambiar el estado', async () => {
    const id = await crearPedidoDirecto(4);
    const campos = `id estado total items {
      cantidad subtotal producto { id tipo nombre precio }
    }`;
    const consulta = await enviarConsultaAutenticada(
      `query Pedido($id: ID!) {
        pedido(id: $id) { ${campos} mesa { id numero pedidos(limit: 1) { ${campos} } } }
      }`,
      { id: String(id) },
      'barista',
    );

    expect(consulta.body.errors).toBeUndefined();
    const pedido = consulta.body.data.pedido;
    expect(pedido.mesa.pedidos).toEqual([{
      id: pedido.id,
      estado: pedido.estado,
      total: pedido.total,
      items: pedido.items,
    }]);
    expect(pedido.items).toHaveLength(2);
    expect(pedido.items[0].subtotal).toBe(14720);
    expect(pedido.items[1].subtotal).toBe(2500);

    const cambio = await request(app)
      .post('/graphql')
      .set('Cookie', `sid=${idSesion}`)
      .set('X-CSRF-Token', tokenCsrf)
      .send({
        query: `mutation Cambiar($id: ID!) {
          cambiarEstadoPedido(id: $id, estado: EN_PREPARACION) { ${campos} mesa { id numero } }
        }`,
        variables: { id: String(id) },
      });

    expect(cambio.body.errors).toBeUndefined();
    expect(cambio.body.data.cambiarEstadoPedido).toEqual({
      id: pedido.id,
      estado: 'EN_PREPARACION',
      total: pedido.total,
      items: pedido.items,
      mesa: { id: pedido.mesa.id, numero: pedido.mesa.numero },
    });
  });

  it('consulta públicamente un pedido de retiro por barra', async () => {
    const id = await crearPedidoDirecto(null);

    const response = await request(app)
      .post('/graphql')
      .send({
        query: 'query Pedido($id: ID!) { pedido(id: $id) { id estado total mesa { id numero } } }',
        variables: { id: String(id) },
      });

    expect(response.body.errors).toBeUndefined();
    expect(response.body.data.pedido).toMatchObject({
      id: String(id),
      estado: 'PENDIENTE',
      total: 17220,
      mesa: null,
    });
  });

  it('devuelve NOT_FOUND y pedido null para un ID válido inexistente', async () => {
    const response = await request(app)
      .post('/graphql')
      .send({
        query: 'query Pedido($id: ID!) { pedido(id: $id) { id } }',
        variables: { id: '2147483647' },
      });

    expect(response.body.data).toEqual({ pedido: null });
    expectErrorCode(response, 'NOT_FOUND');
  });

  it.each([
    ['formato inválido', 'abc'],
    ['cero', '0'],
    ['negativo', '-1'],
    ['fuera de rango', '2147483648'],
  ])('rechaza el ID %s', async (_caso, id) => {
    const response = await request(app)
      .post('/graphql')
      .send({
        query: 'query Pedido($id: ID!) { pedido(id: $id) { id } }',
        variables: { id },
      });

    expectErrorCode(response, 'BAD_USER_INPUT');
  });

  it('rechaza pedidos sin sesión', async () => {
    const response = await request(app)
      .post('/graphql')
      .send({
        query: 'query Pedidos { pedidos(limit: 20) { id } }',
      });

    expectErrorCode(response, 'UNAUTHENTICATED');
  });

  it('rechaza pedidos a un cliente', async () => {
    const response = await enviarConsultaAutenticada(
      'query Pedidos { pedidos(limit: 20) { id } }',
      {},
      'cliente',
    );

    expectErrorCode(response, 'FORBIDDEN');
  });

  it.each(['barista', 'mozo', 'admin'] as const)(
    'permite consultar pedidos al rol %s',
    async (rol) => {
      const id = await crearPedidoDirecto(4);
      const response = await enviarConsultaAutenticada(
        'query Pedidos($limite: Int) { pedidos(limit: $limite) { id mesa { numero } } }',
        { limite: 20 },
        rol,
      );

      expect(response.body.errors).toBeUndefined();
      expect(response.body.data.pedidos).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: String(id), mesa: expect.objectContaining({ numero: 4 }) }),
        ]),
      );
    },
  );

  it('filtra pedidos por mesa', async () => {
    const mesa4 = await crearPedidoDirecto(4);
    const mesa5 = await crearPedidoDirecto(5);

    const response = await enviarConsultaAutenticada(
      'query Pedidos($mesaId: Int) { pedidos(mesaId: $mesaId, limit: 20) { id mesa { numero } } }',
      { mesaId: 4 },
      'barista',
    );

    expect(response.body.errors).toBeUndefined();
    const ids = response.body.data.pedidos.map((pedido: { id: string }) => pedido.id);
    expect(ids).toContain(String(mesa4));
    expect(ids).not.toContain(String(mesa5));
  });

  it('filtra pedidos por estado', async () => {
    const pendiente = await crearPedidoDirecto(4, 'abierto');
    const entregado = await crearPedidoDirecto(4, 'entregado');

    const response = await enviarConsultaAutenticada(
      'query Pedidos($estado: EstadoPedido) { pedidos(estado: $estado, limit: 20) { id estado } }',
      { estado: 'PENDIENTE' },
      'mozo',
    );

    expect(response.body.errors).toBeUndefined();
    const pedidos = response.body.data.pedidos as Array<{ id: string; estado: string }>;
    expect(pedidos).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: String(pendiente), estado: 'PENDIENTE' }),
      ]),
    );
    expect(pedidos).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: String(entregado) }),
      ]),
    );
  });

  it('combina mesa, estado y límite sin perder los ítems del pedido más reciente', async () => {
    await crearPedidoDirecto(4, 'abierto');
    await crearPedidoDirecto(4, 'entregado');
    await crearPedidoDirecto(5, 'abierto');
    const reciente = await crearPedidoDirecto(4, 'abierto');

    const response = await enviarConsultaAutenticada(
      `query Pedidos($mesaId: Int, $estado: EstadoPedido, $limite: Int) {
        pedidos(mesaId: $mesaId, estado: $estado, limit: $limite) {
          id estado items { cantidad producto { id } }
        }
      }`,
      { mesaId: 4, estado: 'PENDIENTE', limite: 1 },
      'admin',
    );

    expect(response.body.errors).toBeUndefined();
    expect(response.body.data.pedidos).toEqual([{
      id: String(reciente),
      estado: 'PENDIENTE',
      items: [
        { cantidad: 2, producto: { id: espressoId } },
        { cantidad: 1, producto: { id: muffinId } },
      ],
    }]);
  });

  it('colaBarra conserva los pedidos activos más recientes y todos sus ítems', async () => {
    const pendiente = await crearPedidoDirecto(4, 'abierto');
    const preparando = await crearPedidoDirecto(5, 'preparando');
    await crearPedidoDirecto(4, 'entregado');

    const response = await enviarConsultaAutenticada(
      `query Cola($limite: Int) {
        colaBarra(limit: $limite) { id estado items { cantidad producto { id } } }
      }`,
      { limite: 2 },
      'barista',
    );

    expect(response.body.errors).toBeUndefined();
    expect(response.body.data.colaBarra).toEqual([
      {
        id: String(preparando),
        estado: 'EN_PREPARACION',
        items: [
          { cantidad: 2, producto: { id: espressoId } },
          { cantidad: 1, producto: { id: muffinId } },
        ],
      },
      {
        id: String(pendiente),
        estado: 'PENDIENTE',
        items: [
          { cantidad: 2, producto: { id: espressoId } },
          { cantidad: 1, producto: { id: muffinId } },
        ],
      },
    ]);
  });

  it('respeta el límite de pedidos', async () => {
    const primero = await crearPedidoDirecto(4);
    const segundo = await crearPedidoDirecto(4);

    const response = await enviarConsultaAutenticada(
      'query Pedidos($limite: Int) { pedidos(limit: $limite) { id } }',
      { limite: 1 },
      'admin',
    );

    expect(response.body.errors).toBeUndefined();
    expect(response.body.data.pedidos).toHaveLength(1);
    expect([String(primero), String(segundo)]).toContain(response.body.data.pedidos[0].id);
  });

  it('rechaza limit inválido', async () => {
    const response = await enviarConsultaAutenticada(
      'query Pedidos($limite: Int) { pedidos(limit: $limite) { id } }',
      { limite: 0 },
      'barista',
    );

    expectErrorCode(response, 'BAD_USER_INPUT');
  });

  it.each([0, -1, 2147483648])(
    'rechaza mesaId inválido %i',
    async (mesaId) => {
      const response = await enviarConsultaAutenticada(
        'query Pedidos($mesaId: Int) { pedidos(mesaId: $mesaId, limit: 20) { id } }',
        { mesaId },
        'barista',
      );

      expectErrorCode(response, 'BAD_USER_INPUT');
    },
  );

  it('devuelve un pedido sin ítems', async () => {
    const id = await crearPedidoDirecto(4, 'abierto', false);

    const response = await request(app)
      .post('/graphql')
      .send({
        query: 'query Pedido($id: ID!) { pedido(id: $id) { id items { cantidad } } }',
        variables: { id: String(id) },
      });

    expect(response.body.errors).toBeUndefined();
    expect(response.body.data.pedido.items).toEqual([]);
  });

  it('rechaza cambiar estado sin sesión', async () => {
    const id = await crearPedidoDirecto(4);
    const agente = request.agent(app);
    const csrf = await agente.post('/graphql').send({ query: 'query TokenCsrf { tokenCsrf }' });

    expect(csrf.status).toBe(200);

    const response = await agente
      .post('/graphql')
      .set('X-CSRF-Token', csrf.body.data.tokenCsrf)
      .send({
        query: 'mutation Cambiar($id: ID!) { cambiarEstadoPedido(id: $id, estado: EN_PREPARACION) { id estado } }',
        variables: { id: String(id) },
      });

    expectErrorCode(response, 'UNAUTHENTICATED');
  });

  it.each(['cliente', 'mozo'] as const)(
    'rechaza cambiar estado al rol %s',
    async (rol) => {
      const id = await crearPedidoDirecto(4);
      const response = await enviarCambioEstado(id, 'EN_PREPARACION', rol);

      expectErrorCode(response, 'FORBIDDEN');
    },
  );

  it.each([
    ['barista', 'abierto', 'EN_PREPARACION', 'preparando'],
    ['admin', 'preparando', 'LISTO', 'listo'],
    ['barista', 'listo', 'ENTREGADO', 'entregado'],
    ['admin', 'abierto', 'CANCELADO', 'cancelado'],
  ] as const)(
    'permite la transición %s desde %s',
    async (rol, estadoInicial, estadoSiguiente, estadoPersistidoFinal) => {
      const id = await crearPedidoDirecto(4, estadoInicial);
      const response = await enviarCambioEstado(
        id,
        estadoSiguiente,
        rol,
      );

      expect(response.body.errors).toBeUndefined();
      expect(response.body.data.cambiarEstadoPedido).toMatchObject({
        id: String(id),
        estado: estadoSiguiente,
      });

      const { rows } = await query<{ estado: string }>(
        'SELECT estado FROM pedidos WHERE id = $1',
        [id],
      );
      expect(rows[0]?.estado).toBe(estadoPersistidoFinal);
    },
  );

  it('rechaza una transición no permitida sin modificar el pedido', async () => {
    const id = await crearPedidoDirecto(4, 'abierto');
    const response = await enviarCambioEstado(id, 'LISTO', 'barista');

    expectErrorCode(response, 'BAD_USER_INPUT');

    const { rows } = await query<{ estado: string }>(
      'SELECT estado FROM pedidos WHERE id = $1',
      [id],
    );
    expect(rows[0]?.estado).toBe('abierto');
  });

  it('serializa cambios simultáneos del mismo pedido y solo permite una transición', async () => {
    const id = await crearPedidoDirecto(4, 'abierto');
    const respuestas = await Promise.all([
      enviarCambioEstado(id, 'EN_PREPARACION', 'barista'),
      enviarCambioEstado(id, 'EN_PREPARACION', 'barista'),
    ]);

    const exitosas = respuestas.filter((response) => !response.body.errors);
    const rechazadas = respuestas.filter((response) => response.body.errors);
    expect(exitosas).toHaveLength(1);
    expect(rechazadas).toHaveLength(1);
    expect(exitosas[0].body.data.cambiarEstadoPedido.estado).toBe('EN_PREPARACION');
    expectErrorCode(rechazadas[0], 'BAD_USER_INPUT');
    const { rows } = await query<{ estado: string }>(
      'SELECT estado FROM pedidos WHERE id = $1',
      [id],
    );
    expect(rows[0]?.estado).toBe('preparando');
  });

  it('revierte el cambio si el pedido actualizado contiene un producto inconsistente', async () => {
    const id = await crearPedidoDirecto(4, 'abierto', false);
    const producto = await query<{ id: number }>(
      `INSERT INTO productos (nombre, tipo, precio_base)
       VALUES ($1, 'tipo-inconsistente', 1000) RETURNING id`,
      [`producto-inconsistente-${randomBytes(8).toString('hex')}`],
    );
    const productoInvalidoId = producto.rows[0].id;

    try {
      await query(
        `INSERT INTO pedido_items (pedido_id, producto_id, cantidad, precio_unitario)
         VALUES ($1, $2, 1, 1000)`,
        [id, productoInvalidoId],
      );
      const response = await enviarCambioEstado(id, 'EN_PREPARACION', 'barista');

      expectErrorCode(response, 'INTERNAL_SERVER_ERROR');
      const { rows } = await query<{ estado: string }>(
        'SELECT estado FROM pedidos WHERE id = $1',
        [id],
      );
      expect(rows[0]?.estado).toBe('abierto');
    } finally {
      await query('DELETE FROM pedido_items WHERE pedido_id = $1 AND producto_id = $2', [
        id, productoInvalidoId,
      ]);
      await query('DELETE FROM productos WHERE id = $1', [productoInvalidoId]);
    }
  });

  it('devuelve NOT_FOUND para un pedido inexistente', async () => {
    const response = await enviarCambioEstado(
      2147483647,
      'EN_PREPARACION',
      'admin',
    );

    expect(response.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          extensions: expect.objectContaining({ code: 'NOT_FOUND' }),
        }),
      ]),
    );
  });
});
