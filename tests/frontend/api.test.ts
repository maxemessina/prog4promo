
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
});
