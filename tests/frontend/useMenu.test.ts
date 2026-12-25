// @vitest-environment jsdom

import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { obtenerProductosMock } = vi.hoisted(() => ({
    obtenerProductosMock: vi.fn(),
}));

vi.mock('../../frontend/src/api/api', () => ({
    obtenerProductos: obtenerProductosMock,
}));

import { useMenu } from '../../frontend/src/menu/useMenu';

describe('useMenu', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('pasa de cargando a listo cuando obtiene los productos', async () => {
        const productos = [
            {
                id: 1,
                tipo: 'expreso' as const,
                nombre: 'Café de prueba',
                tamanio: 'Mediano' as const,
                gramosCafe: 27,
                variedad: {
                    nombre: 'Arábica',
                    descripcion: 'Café de prueba',
                },
                precio: 2500,
            },
        ];

        obtenerProductosMock.mockResolvedValue(productos);

        const { result } = renderHook(() => useMenu());

        expect(result.current.estado).toEqual({
            estado: 'cargando',
        });

        await waitFor(() => {
            expect(result.current.estado).toEqual({
                estado: 'listo',
                productos,
            });
        });

        expect(obtenerProductosMock).toHaveBeenCalledOnce();
    });
    it('pasa a error cuando falla la carga de productos', async () => {
        obtenerProductosMock.mockRejectedValue(
            new Error('No se pudo cargar el menú.')
        );

        const { result } = renderHook(() => useMenu());

        await waitFor(() => {
            expect(result.current.estado).toEqual({
                estado: 'error',
                mensaje: 'No se pudo cargar el menú.',
            });
        });

        expect(obtenerProductosMock).toHaveBeenCalledOnce();
    });
    it('vuelve a cargar los productos cuando se ejecuta reintentar', async () => {
        const productos = [
            {
                id: 1,
                tipo: 'expreso' as const,
                nombre: 'Café de prueba',
                tamanio: 'Mediano' as const,
                gramosCafe: 27,
                variedad: {
                    nombre: 'Arábica',
                    descripcion: 'Café de prueba',
                },
                precio: 2500,
            },
        ];

        obtenerProductosMock
            .mockRejectedValueOnce(new Error('Error de conexión'))
            .mockResolvedValueOnce(productos);

        const { result } = renderHook(() => useMenu());

        await waitFor(() => {
            expect(result.current.estado.estado).toBe('error');
        });

        act(() => {
            result.current.reintentar();
        });

        await waitFor(() => {
            expect(result.current.estado).toEqual({
                estado: 'listo',
                productos,
            });
        });

        expect(obtenerProductosMock).toHaveBeenCalledTimes(2);
    });
});