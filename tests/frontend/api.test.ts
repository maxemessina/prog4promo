
import { afterEach, describe, expect, it, vi } from 'vitest';
import { obtenerProductos } from '../../frontend/src/api/api';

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
});
