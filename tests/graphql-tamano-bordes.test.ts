import request from 'supertest';
import { describe, expect, it } from 'vitest';

import app from '../src/app';

describe('Tamano del transporte GraphQL', () => {
  it('CA-1: rechaza el exceso incluso con un tipo de contenido no soportado', async () => {
    const response = await request(app)
      .post('/graphql')
      .set('Content-Type', 'text/plain')
      .set('Apollo-Require-Preflight', 'true')
      .send('a'.repeat(102401));

    expect(response.status).toBe(413);
  });

  it('CA-1: rechaza formularios que superan el limite', async () => {
    const response = await request(app)
      .post('/graphql')
      .type('form')
      .send(`query=${'a'.repeat(102401)}`);

    expect(response.status).toBe(413);
  });

  it('CA-1: conserva el limite previo del parser JSON para REST', async () => {
    const response = await request(app)
      .post('/api/ruta-inexistente')
      .send({ contenido: 'a'.repeat(102401) });

    expect(response.status).toBe(404);
  });

  it('CA-1: conserva el rechazo de JSON malformado', async () => {
    const response = await request(app)
      .post('/graphql')
      .set('Content-Type', 'application/json')
      .send('{"query":');

    expect(response.status).toBe(400);
  });
});
