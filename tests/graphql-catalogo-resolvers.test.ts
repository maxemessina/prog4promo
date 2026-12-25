
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ApolloServer } from '@apollo/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { formatearError } from '../src/graphql/seguridad';
import type { ContextoGraphql } from '../src/graphql/contexto';
import * as catalogoService from '../src/services/catalogo.service';
import { queryResolvers } from '../src/graphql/resolvers/query';

vi.mock('../src/services/catalogo.service', () => ({
  listar: vi.fn(),
  obtener: vi.fn(),
}));

const typeDefs = readFileSync(
  path.join(process.cwd(), 'src/graphql/schema.graphql'),
  'utf8',
);

describe('Resolvers GraphQL del catálogo', () => {
  let server: ApolloServer<ContextoGraphql>;

  afterEach(async () => {
    if (server) await server.stop();
    vi.clearAllMocks();
  });

  async function iniciarServidor() {
    server = new ApolloServer<ContextoGraphql>({
      typeDefs,
      resolvers: {
        Query: queryResolvers,
      },
      formatError: formatearError,
    });

    await server.start();
  }

  it('CA-1: delega los filtros combinados, incluido el precio máximo, al servicio', async () => {
    vi.mocked(catalogoService.listar).mockResolvedValue([]);

    await iniciarServidor();

    const respuesta = await server.executeOperation(
      {
        query: `
          query Productos($filtro: FiltroProductos) {
            productos(filtro: $filtro) {
              id
              nombre
              precio
            }
          }
        `,
        variables: {
          filtro: {
            tipo: 'EXPRESO',
            origen: 'Colombia',
            texto: 'espresso',
            precioMax: 7360,
          },
        },
      },
      { contextValue: {} as ContextoGraphql },
    );

    expect(respuesta.body.kind).toBe('single');

    if (respuesta.body.kind !== 'single') {
      throw new Error('Se esperaba una respuesta única');
    }

    expect(respuesta.body.singleResult.errors).toBeUndefined();
    expect(catalogoService.listar).toHaveBeenCalledWith({
      tipo: 'espresso',
      variedad: 'Colombia',
      q: 'espresso',
      precioMax: 7360,
    });
  });

  it('CA-1: devuelve el precio calculado por el servicio sin recalcularlo', async () => {
    vi.mocked(catalogoService.listar).mockResolvedValue([
      {
        id: 1,
        nombre: 'Espresso Mediano Colombia',
        tipo: 'espresso',
        variedad: 'Colombia',
        tamano: 'Mediano',
        gramos: 27,
        precio_base: 2500,
        precio_por_gramo: 180,
        descripcion: 'Espresso de prueba',
        activo: true,
        precio: 7360,
      },
    ]);

    await iniciarServidor();

    const respuesta = await server.executeOperation(
      {
        query: `
          query Productos {
            productos {
              id
              nombre
              precio
            }
          }
        `,
      },
      { contextValue: {} as ContextoGraphql },
    );

    expect(respuesta.body.kind).toBe('single');

    if (respuesta.body.kind !== 'single') {
      throw new Error('Se esperaba una respuesta única');
    }

    expect(respuesta.body.singleResult.errors).toBeUndefined();
    expect(respuesta.body.singleResult.data).toMatchObject({
      productos: [
        {
          id: '1',
          nombre: 'Espresso Mediano Colombia',
          precio: 7360,
        },
      ],
    });
  });

  it('CA-3: oculta los detalles internos cuando falla el servicio de catálogo', async () => {
    vi.mocked(catalogoService.listar).mockRejectedValue(
      new Error('Detalle interno de la base de datos'),
    );

    await iniciarServidor();

    const respuesta = await server.executeOperation(
      {
        query: `
          query Productos {
            productos {
              id
              precio
            }
          }
        `,
      },
      { contextValue: {} as ContextoGraphql },
    );

    expect(respuesta.body.kind).toBe('single');

    if (respuesta.body.kind !== 'single') {
      throw new Error('Se esperaba una respuesta única');
    }

    const error = respuesta.body.singleResult.errors?.[0];

    expect(error?.message).toBe('Error interno del servidor');
    expect(error?.extensions?.code).toBe('INTERNAL_SERVER_ERROR');
    expect(error?.message).not.toContain('Detalle interno');
  });

  it('CA-3: devuelve null cuando el producto no existe', async () => {
    vi.mocked(catalogoService.obtener).mockResolvedValue(null);

    await iniciarServidor();

    const respuesta = await server.executeOperation(
      {
        query: `
          query Producto {
            producto(id: "999999") {
              id
            }
          }
        `,
      },
      { contextValue: {} as ContextoGraphql },
    );

    expect(respuesta.body.kind).toBe('single');

    if (respuesta.body.kind !== 'single') {
      throw new Error('Se esperaba una respuesta única');
    }

    expect(respuesta.body.singleResult.errors).toBeUndefined();
    expect(respuesta.body.singleResult.data).toEqual({
      producto: null,
    });
  });

  it('CA-4: rechaza un ID de producto inválido con BAD_USER_INPUT', async () => {
    await iniciarServidor();

    const respuesta = await server.executeOperation(
      {
        query: `
          query Producto {
            producto(id: "abc") {
              id
            }
          }
        `,
      },
      { contextValue: {} as ContextoGraphql },
    );

    expect(respuesta.body.kind).toBe('single');

    if (respuesta.body.kind !== 'single') {
      throw new Error('Se esperaba una respuesta única');
    }

    expect(respuesta.body.singleResult.errors?.[0]?.extensions?.code)
      .toBe('BAD_USER_INPUT');

    expect(catalogoService.obtener).not.toHaveBeenCalled();
  });

  it('CA-4: rechaza un tipo de producto inválido con BAD_USER_INPUT', async () => {
    await iniciarServidor();

    const respuesta = await server.executeOperation(
      {
        query: `
          query Productos($filtro: FiltroProductos) {
            productos(filtro: $filtro) {
              id
            }
          }
        `,
        variables: {
          filtro: {
            tipo: 'NO_EXISTE',
          },
        },
      },
      { contextValue: {} as ContextoGraphql },
    );

    expect(respuesta.body.kind).toBe('single');

    if (respuesta.body.kind !== 'single') {
      throw new Error('Se esperaba una respuesta única');
    }

    expect(respuesta.body.singleResult.errors?.[0]?.extensions?.code)
      .toBe('BAD_USER_INPUT');

    expect(catalogoService.listar).not.toHaveBeenCalled();
  });
});
