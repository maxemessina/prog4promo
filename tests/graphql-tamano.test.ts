import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import app from '../src/app';

const { resolverProducto } = vi.hoisted(() => ({
  resolverProducto: vi.fn(() => null),
}));

vi.mock('../src/graphql/resolvers/query', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/graphql/resolvers/query')>();
  return {
    ...original,
    queryResolvers: { ...original.queryResolvers, producto: resolverProducto },
  };
});

function cuerpoDeBytes(bytes: number): string {
  const cuerpo = JSON.stringify({
    query: 'query Tamano { producto(id: "1") { id } }',
    variables: { relleno: 'dato-privado-de-prueba' },
  });
  const relleno = bytes - Buffer.byteLength(cuerpo, 'utf8');
  if (relleno < 0) throw new Error('El cuerpo solicitado es demasiado pequeno para la prueba');
  const resultado = cuerpo.replace('dato-privado-de-prueba', `dato-privado-de-prueba${'a'.repeat(relleno)}`);
  expect(Buffer.byteLength(resultado, 'utf8')).toBe(bytes);
  return resultado;
}

describe('Tamano del cuerpo GraphQL', () => {
  beforeEach(() => resolverProducto.mockClear());

  it('CA-1: acepta exactamente 102400 bytes', async () => {
    const response = await request(app)
      .post('/graphql')
      .set('Content-Type', 'application/json')
      .send(cuerpoDeBytes(102400));

    expect(response.status).toBe(200);
    expect(response.body.errors).toBeUndefined();
    expect(response.body.data).toEqual({ producto: null });
    expect(resolverProducto).toHaveBeenCalledTimes(1);
  });

  it('CA-1 y CA-2: rechaza 102401 bytes sin ejecutar ni exponer el cuerpo', async () => {
    const response = await request(app)
      .post('/graphql')
      .set('Content-Type', 'application/json')
      .send(cuerpoDeBytes(102401));

    expect(response.status).toBe(413);
    expect(resolverProducto).not.toHaveBeenCalled();
    expect(response.text).not.toContain('dato-privado-de-prueba');
    expect(response.text).not.toContain('query Tamano');
    expect(response.text).not.toMatch(/stack|PayloadTooLargeError/i);
  });
});
