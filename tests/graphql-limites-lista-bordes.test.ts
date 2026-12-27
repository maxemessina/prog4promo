import request from 'supertest';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import app from '../src/app';
import { sesiones } from '../src/middleware/sesion';
import * as usuariosService from '../src/services/usuarios.service';

vi.mock('../src/services/usuarios.service', async (importOriginal) => ({
  ...await importOriginal<typeof import('../src/services/usuarios.service')>(),
  autenticar: vi.fn(),
}));

const { pedidos, pedido, pedidosMesaLoad } = vi.hoisted(() => ({
  pedidos: vi.fn(() => []),
  pedido: vi.fn(() => ({
    mesa: { id: '1', numero: 1 },
  })),
  pedidosMesaLoad: vi.fn(async () => []),
}));

vi.mock('../src/graphql/loaders', () => ({
  crearLoaders: () => ({
    pedidosPorMesa: {
      load: pedidosMesaLoad,
    },
  }),
}));

vi.mock('../src/graphql/resolvers/query', async (importOriginal) => {
  const original =
    await importOriginal<typeof import('../src/graphql/resolvers/query')>();

  return {
    ...original,
    queryResolvers: {
      ...original.queryResolvers,
      pedidos,
      pedido,
    },
  };
});

describe('Limites de listas GraphQL: casos de borde', () => {
  const agente = request.agent(app);

  beforeEach(() => {
    sesiones.clear();
    pedidos.mockClear();
    pedido.mockClear();
    pedidosMesaLoad.mockClear();
  });

  afterEach(() => {
    sesiones.clear();
  });

  async function autenticarBarista(): Promise<void> {
    vi.mocked(usuariosService.autenticar).mockResolvedValue({
      id: 1,
      username: 'barista_prueba',
      password: 'hash-no-utilizado',
      rol: 'barista',
      nombre: 'Barista de prueba',
      creado_en: new Date(),
    });
    const csrf = await agente.post('/graphql').send({ query: 'query TokenCsrf { tokenCsrf }' });
    expect(csrf.status).toBe(200);
    const login = await agente
      .post('/graphql')
      .set('X-CSRF-Token', csrf.body.data.tokenCsrf)
      .send({
        query: 'mutation Login($usuario: String!, $contrasena: String!) { login(usuario: $usuario, contrasena: $contrasena) { id } }',
        variables: { usuario: 'barista_prueba', contrasena: 'correcta' },
      });
    expect(login.status).toBe(200);
    expect(login.body.errors).toBeUndefined();
  }

  it.each([null, 0, -1])(
    'CA-2: rechaza el limite %s antes de resolver',
    async (limite) => {
      const response = await request(app).post('/graphql').send({
        query: 'query Lista($limite: Int) { pedidos(limit: $limite) { id } }',
        variables: { limite },
      });

      expect(response.body.data).toBeUndefined();
      expect(response.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            extensions: expect.objectContaining({
              code: 'BAD_USER_INPUT',
            }),
          }),
        ]),
      );
      expect(pedidos).not.toHaveBeenCalled();
    },
  );

  it('CA-2: rechaza un limite invalido dentro de un fragmento antes de resolver la raiz', async () => {
    const response = await request(app).post('/graphql').send({
      query: `
        query Lista($limite: Int) {
          pedido(id: "1") {
            mesa {
              ...PedidosMesa
            }
          }
        }
        fragment PedidosMesa on Mesa {
          pedidos(limit: $limite) { id }
        }
      `,
      variables: { limite: 101 },
    });

    expect(response.body.data).toBeUndefined();
    expect(response.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          extensions: expect.objectContaining({
            code: 'BAD_USER_INPUT',
          }),
        }),
      ]),
    );
    expect(pedido).not.toHaveBeenCalled();
    expect(pedidosMesaLoad).not.toHaveBeenCalled();
  });

  it.each([
    ['', 20],
    ['(limit: 100)', 100],
  ])(
    'CA-2: Mesa.pedidos admite %s con limite efectivo %i',
    async (argumento, limite) => {
      await autenticarBarista();
      const response = await agente
        .post('/graphql')
        .send({
          query: `query {
            pedido(id: "1") {
              mesa {
                pedidos${argumento} {
                  id
                }
              }
            }
          }`,
        });

      expect(response.body.errors).toBeUndefined();
      expect(pedidosMesaLoad).toHaveBeenCalledWith(
        expect.objectContaining({
          mesaId: 1,
          estado: null,
          limit: limite,
        }),
      );
    },
  );
});
