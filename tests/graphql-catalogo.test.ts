import request from 'supertest';
import { describe, expect, it } from 'vitest';

import app from '../src/app';

describe('API GraphQL de catálogo', () => {
  it('consulta productos y devuelve sus datos', async () => {
    const response = await request(app)
      .post('/graphql')
      .send({
        query: `
          query Productos {
            productos(limit: 5) {
              id
              tipo
              nombre
              precio
            }
          }
        `,
      });

    expect(response.body.errors).toBeUndefined();
    expect(response.body.data.productos).toBeDefined();
    expect(response.body.data.productos.length).toBeGreaterThan(0);
    expect(response.body.data.productos.length).toBeLessThanOrEqual(5);
    expect(response.body.data.productos[0]).toEqual(
      expect.objectContaining({
        id: expect.any(String),
        tipo: expect.any(String),
        nombre: expect.any(String),
        precio: expect.any(Number),
      }),
    );
  });

  it('consulta un producto por ID', async () => {
    const listado = await request(app)
      .post('/graphql')
      .send({
        query: 'query { productos(limit: 1) { id nombre } }',
      });

    const id = listado.body.data.productos[0].id;

    const response = await request(app)
      .post('/graphql')
      .send({
        query: 'query Producto($id: ID!) { producto(id: $id) { id nombre precio } }',
        variables: { id },
      });

    expect(response.body.errors).toBeUndefined();
    expect(response.body.data.producto).toMatchObject({
      id,
      nombre: expect.any(String),
      precio: expect.any(Number),
    });
  });

  it('filtra productos por tipo', async () => {
    const response = await request(app)
      .post('/graphql')
      .send({
        query: `
          query ProductosPorTipo {
            productos(filtro: { tipo: PASTELERIA }) {
              tipo
            }
          }
        `,
      });

    expect(response.body.errors).toBeUndefined();
    expect(response.body.data.productos.length).toBeGreaterThan(0);
    expect(response.body.data.productos).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ tipo: 'PASTELERIA' }),
      ]),
    );
    expect(response.body.data.productos.every(
      (producto: { tipo: string }) => producto.tipo === 'PASTELERIA',
    )).toBe(true);
  });

  it('filtra productos por origen', async () => {
    const response = await request(app)
      .post('/graphql')
      .send({
        query: `
          query ProductosPorOrigen {
            productos(filtro: { origen: "Brasil" }) {
              variedad {
                nombre
              }
            }
          }
        `,
      });

    expect(response.body.errors).toBeUndefined();
    expect(response.body.data.productos.length).toBeGreaterThan(0);
    expect(response.body.data.productos.every(
      (producto: { variedad: { nombre: string } | null }) =>
        producto.variedad?.nombre === 'Brasil',
    )).toBe(true);
  });

  it('filtra productos por texto', async () => {
    const response = await request(app)
      .post('/graphql')
      .send({
        query: `
          query ProductosPorTexto {
            productos(filtro: { texto: "Muffin" }) {
              nombre
            }
          }
        `,
      });

    expect(response.body.errors).toBeUndefined();
    expect(response.body.data.productos.length).toBeGreaterThan(0);
    expect(response.body.data.productos.every(
      (producto: { nombre: string }) => producto.nombre.includes('Muffin'),
    )).toBe(true);
  });

  it('devuelve null para un producto inexistente', async () => {
    const response = await request(app)
      .post('/graphql')
      .send({
        query: 'query { producto(id: "2147483647") { id nombre } }',
      });

    expect(response.body.errors).toBeUndefined();
    expect(response.body.data.producto).toBeNull();
  });

  it('rechaza un ID de producto inválido', async () => {
    const response = await request(app)
      .post('/graphql')
      .send({
        query: 'query { producto(id: "abc") { id nombre } }',
      });

    expect(response.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          extensions: expect.objectContaining({
            code: 'BAD_USER_INPUT',
          }),
        }),
      ]),
    );
  });
});