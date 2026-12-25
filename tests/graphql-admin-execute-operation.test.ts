import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/services/reportes.service', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../src/services/reportes.service')>();

  return {
    ...actual,
    reportePorOrigen: vi.fn().mockResolvedValue([]),
  };
});

import { server } from '../src/graphql/endpoint';
import type { ContextoGraphql } from '../src/graphql/contexto';
import * as reportesService from '../src/services/reportes.service';

const contextoAdmin = {
  sesion: {
    usuario: {
      id: 1,
      username: 'admin_prueba',
      rol: 'admin',
    },
  },
  validarCsrf: () => undefined,
} as unknown as ContextoGraphql;

describe('TFGCO-7: resolvers administrativos con executeOperation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('CA-4: rechaza fechas inválidas en reportePorOrigen con BAD_USER_INPUT', async () => {
    const resultado = await server.executeOperation(
      {
        query: `
          query {
            reportePorOrigen(desde: "fecha-invalida", hasta: "2026-12-31") {
              origen
              unidades
              facturado
            }
          }
        `,
      },
      { contextValue: contextoAdmin },
    );

    expect(resultado.body.kind).toBe('single');

    if (resultado.body.kind !== 'single') {
      throw new Error('Se esperaba una respuesta única');
    }

    expect(resultado.body.singleResult.errors?.[0]?.extensions?.code).toBe(
      'BAD_USER_INPUT',
    );
    expect(reportesService.reportePorOrigen).not.toHaveBeenCalled();
  });
});