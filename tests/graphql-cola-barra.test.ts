
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import app from '../src/app';
import * as db from '../src/db';
import { inicializarBase } from '../src/inicializar';

const identificador = randomBytes(6).toString('hex');
const username = `cola_barra_mozo_${identificador}`;
const usernameBarista = `cola_barra_barista_${identificador}`;
const usernameAdmin = `cola_barra_admin_${identificador}`;
const password = 'ClaveIntegracion123!';
const nombre = `Mozo Integracion ${identificador}`;
const nombreBarista = `Barista Integracion ${identificador}`;
const nombreAdmin = `Admin Integracion ${identificador}`;
const nombreProducto = `Producto Cola Barra ${identificador}`;

const agente = request.agent(app);
const agenteBarista = request.agent(app);
const agenteAdmin = request.agent(app);

let pedidoId: number;
let productoId: number;

async function obtenerTokenCsrf(): Promise<string> {
    const respuesta = await agente
        .post('/graphql')
        .send({ query: 'query TokenCsrf { tokenCsrf }' });

    expect(respuesta.status).toBe(200);

    return respuesta.body.data.tokenCsrf;
}

describe('API GraphQL de cola de barra', () => {
    beforeAll(async () => {
        await inicializarBase();

        const passwordHash = await bcrypt.hash(password, 10);

        await db.query(
            `INSERT INTO usuarios (username, password, rol, nombre)
             VALUES ($1, $2, $3, $4)`,
            [username, passwordHash, 'mozo', nombre],
        );
        const passwordHashAdmin = await bcrypt.hash(password, 10);

        await db.query(
            `INSERT INTO usuarios (username, password, rol, nombre)
             VALUES ($1, $2, $3, $4)`,
            [usernameAdmin, passwordHashAdmin, 'admin', nombreAdmin],
        );

        const passwordHashBarista = await bcrypt.hash(password, 10);

        await db.query(
            `INSERT INTO usuarios (username, password, rol, nombre)
             VALUES ($1, $2, $3, $4)`,
            [usernameBarista, passwordHashBarista, 'barista', nombreBarista],
        );

        const producto = await db.query<{ id: number }>(
            `INSERT INTO productos (nombre, tipo, precio_base)
             VALUES ($1, $2, $3)
             RETURNING id`,
            [nombreProducto, 'espresso', 2500],
        );

        productoId = producto.rows[0].id;

        const pedido = await db.query<{ id: number }>(
            `INSERT INTO pedidos (estado, total)
             VALUES ($1, $2)
             RETURNING id`,
            ['abierto', 5000],
        );

        pedidoId = pedido.rows[0].id;

        await db.query(
            `INSERT INTO pedido_items (pedido_id, producto_id, cantidad, precio_unitario)
             VALUES ($1, $2, $3, $4)`,
            [pedidoId, productoId, 2, 2500],
        );
    });

    afterAll(async () => {
        try {
            await db.query('DELETE FROM pedidos WHERE id = $1', [pedidoId]);
            await db.query('DELETE FROM productos WHERE id = $1', [productoId]);
            await db.query('DELETE FROM usuarios WHERE username = $1', [username]);
            await db.query('DELETE FROM usuarios WHERE username = $1', [usernameBarista]);
            await db.query('DELETE FROM usuarios WHERE username = $1', [usernameAdmin]);
        } finally {
            await db.pool.end();
        }
    });

    it('rechaza la consulta de colaBarra para un usuario anónimo', async () => {
        const response = await request(app)
            .post('/graphql')
            .send({
                query: `
                    query ColaBarra {
                        colaBarra {
                            id
                            estado
                        }
                    }
                `,
            });

        expect(response.body.errors).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    extensions: expect.objectContaining({
                        code: 'UNAUTHENTICATED',
                    }),
                }),
            ]),
        );
    });

    it('rechaza la consulta de colaBarra para un usuario con rol mozo', async () => {
        const tokenInicial = await obtenerTokenCsrf();

        const login = await agente
            .post('/graphql')
            .set('X-CSRF-Token', tokenInicial)
            .send({
                query: `
                    mutation {
                        login(usuario: "${username}", contrasena: "${password}") {
                            usuario
                            rol
                        }
                    }
                `,
            });

        expect(login.body.errors).toBeUndefined();
        expect(login.body.data.login.rol).toBe('MOZO');

        const tokenSesion = await obtenerTokenCsrf();

        const response = await agente
            .post('/graphql')
            .set('X-CSRF-Token', tokenSesion)
            .send({
                query: `
                    query ColaBarra {
                        colaBarra {
                            id
                            estado
                        }
                    }
                `,
            });

        expect(response.body.errors).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    extensions: expect.objectContaining({
                        code: 'FORBIDDEN',
                    }),
                }),
            ]),
        );
    });


    it('permite que un usuario barista consulte la cola con sus pedidos e items', async () => {
        const respuestaInicial = await agenteBarista
            .post('/graphql')
            .send({ query: 'query TokenCsrf { tokenCsrf }' });

        expect(respuestaInicial.status).toBe(200);

        const tokenInicial = respuestaInicial.body.data.tokenCsrf;

        const login = await agenteBarista
            .post('/graphql')
            .set('X-CSRF-Token', tokenInicial)
            .send({
                query: `
                    mutation {
                        login(usuario: "${usernameBarista}", contrasena: "${password}") {
                            usuario
                            rol
                        }
                    }
                `,
            });

        expect(login.body.errors).toBeUndefined();
        expect(login.body.data.login.rol).toBe('BARISTA');

        const respuestaSesion = await agenteBarista
            .post('/graphql')
            .send({ query: 'query TokenCsrf { tokenCsrf }' });

        const response = await agenteBarista
            .post('/graphql')
            .set(
                'X-CSRF-Token',
                respuestaSesion.body.data.tokenCsrf,
            )
            .send({
                query: `
                    query ColaBarra {
                        colaBarra {
                            id
                            estado
                            items {
                                cantidad
                                subtotal
                            }
                        }
                    }
                `,
            });

        expect(response.body.errors).toBeUndefined();

        const pedido = response.body.data.colaBarra.find(
            (item: { id: string }) => item.id === String(pedidoId),
        );

        expect(pedido).toMatchObject({
            id: String(pedidoId),
            estado: 'PENDIENTE',
            items: [
                {
                    cantidad: 2,
                    subtotal: 5000,
                },
            ],
        });
    });

    it('permite que un usuario admin consulte la cola de barra', async () => {
        const respuestaInicial = await agenteAdmin
            .post('/graphql')
            .send({ query: 'query TokenCsrf { tokenCsrf }' });

        expect(respuestaInicial.status).toBe(200);

        const tokenInicial = respuestaInicial.body.data.tokenCsrf;

        const login = await agenteAdmin
            .post('/graphql')
            .set('X-CSRF-Token', tokenInicial)
            .send({
                query: `
                    mutation {
                        login(usuario: "${usernameAdmin}", contrasena: "${password}") {
                            usuario
                            rol
                        }
                    }
                `,
            });

        expect(login.body.errors).toBeUndefined();
        expect(login.body.data.login.rol).toBe('ADMIN');

        const respuestaSesion = await agenteAdmin
            .post('/graphql')
            .send({ query: 'query TokenCsrf { tokenCsrf }' });

        const response = await agenteAdmin
            .post('/graphql')
            .set(
                'X-CSRF-Token',
                respuestaSesion.body.data.tokenCsrf,
            )
            .send({
                query: `
                    query ColaBarra {
                        colaBarra {
                            id
                            estado
                        }
                    }
                `,
            });

        expect(response.body.errors).toBeUndefined();

        expect(response.body.data.colaBarra).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    id: String(pedidoId),
                    estado: 'PENDIENTE',
                }),
            ]),
        );
    });
});
