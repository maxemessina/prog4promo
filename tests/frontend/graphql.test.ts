
// @vitest-environment jsdom

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { graphql, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import {
    obtenerProductos,
    crearPedido,
    obtenerPedido,
    iniciarSesion,
    cerrarSesion,
} from '../../frontend/src/api/api';

const graphqlApi = graphql.link('/graphql');

const server = setupServer();

const codigoCliente = readFileSync(
    resolve(process.cwd(), 'src/public/js/graphql.js'),
    'utf8'
);

function cargarClienteGraphQL() {
    const fetchOriginal = globalThis.fetch;

    window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
        const url = new URL(
            typeof input === 'string' ? input : input.toString(),
            window.location.origin
        );

        return fetchOriginal(url, init);
    };

    window.eval(codigoCliente);
}

describe('Integración del cliente GraphQL con MSW', () => {
    beforeAll(() => {
        server.listen({ onUnhandledRequest: 'error' });
    });

    afterEach(() => {
        server.resetHandlers();
    });

    afterAll(() => {
        server.close();
    });

    it('CA-1: renueva CSRF al iniciar y cerrar sesión antes de la siguiente mutación', async () => {
        let tokenActual = 'token-anonimo';
        const tokensEnviados: Array<string | null> = [];

        server.use(
            graphqlApi.query('TokenCsrf', () => HttpResponse.json({ data: { tokenCsrf: tokenActual } })),
            graphqlApi.mutation('LoginMenuTP3', ({ request }) => {
                const token = request.headers.get('X-CSRF-Token');
                tokensEnviados.push(token);
                if (token !== tokenActual) return HttpResponse.json({}, { status: 403 });
                tokenActual = 'token-sesion';
                return HttpResponse.json({
                    data: { login: { id: '1', usuario: 'cliente', rol: 'CLIENTE' } },
                });
            }),
            graphqlApi.mutation('CrearPedidoMenuTP3', ({ request }) => {
                const token = request.headers.get('X-CSRF-Token');
                tokensEnviados.push(token);
                if (token !== tokenActual) return HttpResponse.json({}, { status: 403 });
                return HttpResponse.json({
                    data: {
                        crearPedido: {
                            id: '1',
                            mesa: null,
                            estado: 'PENDIENTE',
                            items: [{ producto: { id: '1' }, cantidad: 1, subtotal: 100 }],
                            total: 100,
                        },
                    },
                });
            }),
            graphqlApi.mutation('LogoutMenuTP3', ({ request }) => {
                const token = request.headers.get('X-CSRF-Token');
                tokensEnviados.push(token);
                if (token !== tokenActual) return HttpResponse.json({}, { status: 403 });
                tokenActual = 'token-anonimo-nuevo';
                return HttpResponse.json({ data: { logout: true } });
            }),
        );

        cargarClienteGraphQL();
        await iniciarSesion('cliente', 'clave');
        await crearPedido(undefined, [{ productoId: 1, cantidad: 1 }]);
        await cerrarSesion();
        await iniciarSesion('cliente', 'clave');

        expect(tokensEnviados).toEqual([
            'token-anonimo', 'token-sesion', 'token-sesion', 'token-anonimo-nuevo',
        ]);
    });

    it('CA-2: consulta productos mediante graphql.query de MSW', async () => {
        let variablesRecibidas: Record<string, unknown> | undefined;

        server.use(
            graphqlApi.query('ProductosMenuTP3', ({ variables }) => {
                variablesRecibidas = variables;

                return HttpResponse.json({
                    data: {
                        productos: [],
                    },
                });
            })
        );

        cargarClienteGraphQL();

        const respuesta = await obtenerProductos();

        expect(respuesta).toEqual([]);
        expect(variablesRecibidas).toEqual({});
    });

    it('CA-2: propaga errores GraphQL recibidos desde MSW', async () => {
        server.use(
            graphqlApi.query('ProductosMenuTP3', () => {
                return HttpResponse.json({
                    errors: [
                        {
                            message: 'No se pudo consultar el catálogo.',
                        },
                    ],
                });
            })
        );

        cargarClienteGraphQL();

        await expect(obtenerProductos()).rejects.toThrow(
            'No se pudo consultar el catálogo.'
        );
    });

    it('CA-2: crea pedidos mediante graphql.mutation de MSW y envía CSRF', async () => {
        let variablesRecibidas: Record<string, unknown> | undefined;
        let tokenRecibido: string | null = null;

        server.use(
            graphqlApi.query('TokenCsrf', () => {
                return HttpResponse.json({
                    data: { tokenCsrf: 'token-prueba' },
                });
            }),

            graphqlApi.mutation('CrearPedidoMenuTP3', ({ request, variables }) => {
                variablesRecibidas = variables;
                tokenRecibido = request.headers.get('X-CSRF-Token');

                return HttpResponse.json({
                    data: {
                        crearPedido: {
                            id: '15',
                            mesa: {
                                id: '5',
                                numero: 5,
                            },
                            estado: 'PENDIENTE',
                            items: [
                                {
                                    producto: {
                                        id: '1',
                                    },
                                    cantidad: 2,
                                    subtotal: 5000,
                                },
                                {
                                    producto: {
                                        id: '3',
                                    },
                                    cantidad: 1,
                                    subtotal: 2500,
                                },
                            ],
                            total: 7500,
                        },
                    },
                });
            })
        );

        cargarClienteGraphQL();

        const respuesta = await crearPedido(5, [
            { productoId: 1, cantidad: 2 },
            { productoId: 3, cantidad: 1 },
        ]);

        expect(respuesta.id).toBe(15);
        expect(respuesta.mesaId).toBe(5);
        expect(respuesta.items).toEqual([
            { productoId: 1, cantidad: 2 },
            { productoId: 3, cantidad: 1 },
        ]);

        expect(variablesRecibidas).toEqual({
            input: {
                mesaId: 5,
                items: [
                    { productoId: '1', cantidad: 2 },
                    { productoId: '3', cantidad: 1 },
                ],
            },
        });

        expect(tokenRecibido).toBe('token-prueba');
    });

    it('CA-2: consulta pedidos mediante graphql.query de MSW', async () => {
        let variablesRecibidas: Record<string, unknown> | undefined;

        server.use(
            graphqlApi.query('PedidoMenuTP3', ({ variables }) => {
                variablesRecibidas = variables;

                return HttpResponse.json({
                    data: {
                        pedido: {
                            id: '15',
                            mesa: {
                                id: '5',
                                numero: 5,
                            },
                            estado: 'PENDIENTE',
                            items: [
                                {
                                    producto: {
                                        id: '1',
                                    },
                                    cantidad: 2,
                                    subtotal: 5000,
                                },
                            ],
                            total: 5000,
                        },
                    },
                });
            })
        );

        cargarClienteGraphQL();

        const respuesta = await obtenerPedido('15');

        expect(respuesta.id).toBe(15);
        expect(respuesta.mesaId).toBe(5);
        expect(respuesta.items).toEqual([
            { productoId: 1, cantidad: 2 },
        ]);
        expect(variablesRecibidas).toEqual({ id: '15' });
    });
    it('CA-2: propaga errores GraphQL recibidos al crear un pedido', async () => {
        server.use(
            graphqlApi.query('TokenCsrf', () => {
                return HttpResponse.json({
                    data: { tokenCsrf: 'token-prueba' },
                });
            }),

            graphqlApi.mutation('CrearPedidoMenuTP3', () => {
                return HttpResponse.json({
                    errors: [
                        {
                            message: 'No se pudo crear el pedido.',
                        },
                    ],
                });
            })
        );

        cargarClienteGraphQL();

        await expect(
            crearPedido(5, [{ productoId: 1, cantidad: 2 }])
        ).rejects.toThrow('No se pudo crear el pedido.');
    });
    it('CA-2: propaga errores GraphQL recibidos al iniciar sesión', async () => {
        server.use(
            graphqlApi.query('TokenCsrf', () => {
                return HttpResponse.json({
                    data: { tokenCsrf: 'token-prueba' },
                });
            }),

            graphqlApi.mutation('LoginMenuTP3', () => {
                return HttpResponse.json({
                    errors: [
                        {
                            message: 'No se pudo iniciar sesión.',
                        },
                    ],
                });
            })
        );

        cargarClienteGraphQL();

        await expect(
            iniciarSesion('usuario', 'contrasena')
        ).rejects.toThrow('No se pudo iniciar sesión.');
    });
});
