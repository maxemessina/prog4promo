
import { afterEach, describe, expect, it, vi } from 'vitest';
import { crearPedido, obtenerProductos, obtenerPedido, iniciarSesion } from '../../frontend/src/api/api';

describe('API GraphQL del menú React', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('CA-1: consulta productos mediante una operación GraphQL nombrada', async () => {
        const consultar = vi.fn().mockResolvedValue({
            productos: [],
        });

        vi.stubGlobal('window', { consultar });

        await obtenerProductos();

        expect(consultar).toHaveBeenCalledOnce();

        const [operacion, variables] = consultar.mock.calls[0];

        expect(operacion).toContain('query Productos');
        expect(operacion).toContain('productos');
        expect(variables).toEqual({});
    });

    it('rechaza respuestas de productos que no cumplen el esquema', async () => {
        const consultar = vi.fn().mockResolvedValue({
            productos: [
                {
                    id: 1,
                    tipo: 'DESCONOCIDO',
                    nombre: 'Producto inválido',
                    tamanio: null,
                    gramosCafe: null,
                    variedad: null,
                    precio: 2500,
                },
            ],
        });

        vi.stubGlobal('window', { consultar });

        await expect(obtenerProductos()).rejects.toThrow();
    });

    it('CA-4: crea un pedido mediante la mutación GraphQL nombrada', async () => {
        const consultar = vi.fn().mockResolvedValue({
            crearPedido: {
                id: '15',
                mesa: {
                    id: '5',
                    numero: 5,
                },
                estado: 'PENDIENTE',
                items: [
                    {
                        producto: { id: '1' },
                        cantidad: 2,
                        subtotal: 5000,
                    },
                ],
                total: 5000,
            },
        });

        vi.stubGlobal('window', { consultar });

        const items = [
            { productoId: 1, cantidad: 2 },
            { productoId: 3, cantidad: 1 },
        ];

        await crearPedido(5, items);

        expect(consultar).toHaveBeenCalledOnce();

        const [operacion, variables] = consultar.mock.calls[0];

        expect(operacion).toContain('mutation CrearPedido');
        expect(operacion).toContain('crearPedido');
        expect(variables).toEqual({
            input: {
                mesaId: 5,
                items: [
                    { productoId: '1', cantidad: 2 },
                    { productoId: '3', cantidad: 1 },
                ],
            },
        });
    });

    it('CA-5: consulta un pedido mediante una operación GraphQL nombrada', async () => {
        const consultar = vi.fn().mockResolvedValue({
            pedido: {
                id: '15',
                mesa: {
                    id: '5',
                    numero: 5,
                },
                estado: 'PENDIENTE',
                items: [
                    {
                        producto: { id: '1' },
                        cantidad: 2,
                        subtotal: 5000,
                    },
                ],
                total: 5000,
            },
        });

        vi.stubGlobal('window', { consultar });

        await obtenerPedido('15');

        expect(consultar).toHaveBeenCalledOnce();

        const [operacion, variables] = consultar.mock.calls[0];

        expect(operacion).toContain('query Pedido');
        expect(operacion).toContain('pedido');
        expect(variables).toEqual({ id: '15' });
    });

    it('rechaza respuestas inválidas al crear un pedido', async () => {
        const consultar = vi.fn().mockResolvedValue({
            crearPedido: {
                id: '15',
                mesa: {
                    id: '5',
                    numero: 5,
                },
                estado: 'ESTADO_INVALIDO',
                items: [
                    {
                        producto: { id: '1' },
                        cantidad: 2,
                        subtotal: 5000,
                    },
                ],
                total: 5000,
            },
        });

        vi.stubGlobal('window', { consultar });

        await expect(
            crearPedido(5, [{ productoId: 1, cantidad: 2 }])
        ).rejects.toThrow();
    });

    it('rechaza respuestas inválidas al consultar un pedido', async () => {
        const consultar = vi.fn().mockResolvedValue({
            pedido: {
                id: '15',
                mesa: {
                    id: '5',
                    numero: 5,
                },
                estado: 'ESTADO_INVALIDO',
                items: [
                    {
                        producto: { id: '1' },
                        cantidad: 2,
                        subtotal: 5000,
                    },
                ],
                total: 5000,
            },
        });

        vi.stubGlobal('window', { consultar });

        await expect(obtenerPedido('15')).rejects.toThrow();
    });

    it('rechaza cantidades inválidas antes de enviar el pedido a GraphQL', async () => {
        const consultar = vi.fn();

        vi.stubGlobal('window', { consultar });

        await expect(
            crearPedido(5, [{ productoId: 1, cantidad: 0 }])
        ).rejects.toThrow();

        expect(consultar).not.toHaveBeenCalled();
    });

    it('rechaza identificadores vacíos antes de consultar el pedido en GraphQL', async () => {
        const consultar = vi.fn();

        vi.stubGlobal('window', { consultar });

        await expect(obtenerPedido('')).rejects.toThrow();

        expect(consultar).not.toHaveBeenCalled();
    });
    it('rechaza credenciales vacías antes de enviar el login a GraphQL', async () => {
        const consultar = vi.fn();

        vi.stubGlobal('window', { consultar });

        await expect(
            iniciarSesion('', 'contrasena')
        ).rejects.toThrow();

        expect(consultar).not.toHaveBeenCalled();
    });
});
