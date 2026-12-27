
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import app from '../src/app';
import * as db from '../src/db';
import { inicializarBase } from '../src/inicializar';

const identificador = randomBytes(6).toString('hex');
const username = `graphql_test_${identificador}`;
const password = 'ClaveIntegracion123!';
const nombreAutor = `Autor Integracion ${identificador}`;
const textoResena = `Resena de integracion ${identificador}`;

const agente = request.agent(app);

async function obtenerTokenCsrf(): Promise<string> {
  const respuesta = await agente
    .post('/graphql')
    .send({ query: 'query TokenCsrf { tokenCsrf }' });

  expect(respuesta.status).toBe(200);

  return respuesta.body.data.tokenCsrf;
}

describe('GraphQL - Integracion de reseñas con PostgreSQL', () => {
  beforeAll(async () => {
    await inicializarBase();

    const passwordHash = await bcrypt.hash(password, 10);

    await db.query(
      `INSERT INTO usuarios (username, password, rol, nombre)
       VALUES ($1, $2, $3, $4)`,
      [username, passwordHash, 'cliente', nombreAutor]
    );
  });

  afterAll(async () => {
    try {
      await db.query(
        'DELETE FROM comentarios WHERE autor = $1',
        [nombreAutor]
      );

      await db.query(
        'DELETE FROM usuarios WHERE username = $1',
        [username]
      );
    } finally {
      await db.pool.end();
    }
  });

  it('permite iniciar sesión, guardar una reseña y consultarla desde PostgreSQL', async () => {
    // 1. Obtener token CSRF e iniciar sesión realmente.
    const tokenInicial = await obtenerTokenCsrf();

    const login = await agente
      .post('/graphql')
      .set('X-CSRF-Token', tokenInicial)
      .send({
        query: `
          mutation {
            login(usuario: "${username}", contrasena: "${password}") {
              id
              usuario
              rol
            }
          }
        `,
      });

    expect(login.body.errors).toBeUndefined();
    expect(login.body.data.login.usuario).toBe(username);

    // 2. Obtener el token correspondiente a la sesión iniciada.
    const tokenSesion = await obtenerTokenCsrf();

    // 3. Crear la reseña mediante GraphQL.
    const creacion = await agente
      .post('/graphql')
      .set('X-CSRF-Token', tokenSesion)
      .send({
        query: `
          mutation CrearResena($texto: String!, $puntaje: Int!) {
            crearResena(texto: $texto, puntaje: $puntaje) {
              id
              autor
              texto
              puntaje
              creadaEn
            }
          }
        `,
        variables: {
          texto: textoResena,
          puntaje: 5,
        },
      });

    expect(creacion.body.errors).toBeUndefined();
    expect(creacion.body.data.crearResena).toMatchObject({
      autor: nombreAutor,
      texto: textoResena,
      puntaje: 5,
    });

    const idResena = Number(creacion.body.data.crearResena.id);

    // 4. Comprobar directamente que PostgreSQL guardó la reseña.
    const guardada = await db.query(
      'SELECT * FROM comentarios WHERE id = $1',
      [idResena]
    );

    expect(guardada.rows).toHaveLength(1);
    expect(guardada.rows[0]).toMatchObject({
      autor: nombreAutor,
      texto: textoResena,
      calificacion: 5,
    });

    // 5. Consultar las reseñas públicamente mediante GraphQL.
    const consulta = await agente
      .post('/graphql')
      .send({
        query: `
          query {
            resenas {
              id
              autor
              texto
              puntaje
              creadaEn
            }
          }
        `,
      });

    expect(consulta.body.errors).toBeUndefined();

    const resenaConsultada = consulta.body.data.resenas.find(
      (resena: { id: string }) => resena.id === String(idResena)
    );

    expect(resenaConsultada).toMatchObject({
      id: String(idResena),
      autor: nombreAutor,
      texto: textoResena,
      puntaje: 5,
    });
  });
});
