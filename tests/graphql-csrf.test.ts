import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import app from '../src/app';
import { sesiones } from '../src/middleware/sesion';

const { logout } = vi.hoisted(() => ({ logout: vi.fn(() => true) }));

vi.mock('../src/graphql/resolvers/mutation', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/graphql/resolvers/mutation')>();
  return { ...original, mutationResolvers: { ...original.mutationResolvers, logout } };
});

const mutacion = { query: 'mutation CerrarSesion { logout }', operationName: 'CerrarSesion' };
const consulta = { query: 'query Consulta { __typename }', operationName: 'Consulta' };

describe('CA-4: CSRF y transporte GraphQL', () => {
  let idSesion: string;
  let otroId: string;
  let token: string;
  let otroToken: string;

  beforeEach(() => {
    logout.mockClear();
    idSesion = randomBytes(32).toString('hex');
    otroId = randomBytes(32).toString('hex');
    token = randomBytes(32).toString('hex');
    otroToken = randomBytes(32).toString('hex');
    const ahora = Date.now();
    const usuario = { id: 1, username: 'csrf-test', rol: 'cliente' as const, nombre: null };
    sesiones.set(idSesion, { usuario, creadaEn: ahora, expiraEn: ahora + 60_000, csrfToken: token });
    sesiones.set(otroId, { usuario, creadaEn: ahora, expiraEn: ahora + 60_000, csrfToken: otroToken });
  });

  afterEach(() => {
    sesiones.delete(idSesion);
    sesiones.delete(otroId);
  });

  it.each([
    ['ausente', ''],
    ['invalido', 'invalido'],
    ['de otra sesion', 'otro'],
  ])('rechaza una mutacion autenticada con token %s antes del resolver', async (_caso, valor) => {
    const peticion = request(app).post('/graphql').set('Cookie', `sid=${idSesion}`);
    if (valor) peticion.set('X-CSRF-Token', valor === 'otro' ? otroToken : valor);
    const response = await peticion.send(mutacion);

    expect(response.status).toBe(403);
    expect(logout).not.toHaveBeenCalled();
    expect(sesiones.has(idSesion)).toBe(true);
  });

  it('acepta una mutacion autenticada con el token de su sesion', async () => {
    const response = await request(app).post('/graphql')
      .set('Host', 'localhost')
      .set('Origin', 'http://localhost')
      .set('Cookie', `sid=${idSesion}`)
      .set('X-CSRF-Token', token)
      .send(mutacion);

    expect(response.status).toBe(200);
    expect(response.body.errors).toBeUndefined();
    expect(response.body.data).toEqual({ logout: true });
    expect(logout).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['Origin', 'https://origen-invalido.example'],
    ['Referer', 'https://origen-invalido.example/pagina'],
  ])('rechaza %s ajeno aun con token valido', async (cabecera, valor) => {
    const response = await request(app).post('/graphql')
      .set('Cookie', `sid=${idSesion}`)
      .set('X-CSRF-Token', token)
      .set(cabecera, valor)
      .send(mutacion);

    expect(response.status).toBe(403);
    expect(logout).not.toHaveBeenCalled();
  });

  it('permite una mutacion anonima con su cookie y token CSRF', async () => {
    const agente = request.agent(app);
    const csrf = await agente.post('/graphql').send({ query: 'query TokenCsrf { tokenCsrf }' });
    expect(csrf.status).toBe(200);
    expect(csrf.body.data.tokenCsrf).toMatch(/^[a-f0-9]{64}$/);

    const response = await agente.post('/graphql')
      .set('X-CSRF-Token', csrf.body.data.tokenCsrf)
      .send(mutacion);

    expect(response.status).toBe(200);
    expect(response.body.errors).toBeUndefined();
    expect(response.body.data).toEqual({ logout: true });
    expect(logout).toHaveBeenCalledTimes(1);
  });

  it('rechaza una mutacion anonima sin token', async () => {
    const response = await request(app).post('/graphql').send(mutacion);

    expect(response.status).toBe(403);
    expect(logout).not.toHaveBeenCalled();
  });

  it('permite una consulta JSON sin token', async () => {
    const response = await request(app).post('/graphql').send(consulta);

    expect(response.status).toBe(200);
    expect(response.body.errors).toBeUndefined();
    expect(response.body.data).toEqual({ __typename: 'Query' });
    expect(logout).not.toHaveBeenCalled();
  });

  it('verifica la operacion seleccionada cuando el documento tambien contiene una query', async () => {
    const response = await request(app).post('/graphql')
      .set('Cookie', `sid=${idSesion}`)
      .send({
        query: 'query Consulta { __typename } mutation CerrarSesion { logout }',
        operationName: 'CerrarSesion',
      });

    expect(response.status).toBe(403);
    expect(logout).not.toHaveBeenCalled();
  });

  it('permite seleccionar una query sin token aunque el documento contenga una mutacion', async () => {
    const response = await request(app).post('/graphql').send({
      query: 'query Consulta { __typename } mutation CerrarSesion { logout }',
      operationName: 'Consulta',
    });

    expect(response.status).toBe(200);
    expect(response.body.errors).toBeUndefined();
    expect(response.body.data).toEqual({ __typename: 'Query' });
    expect(logout).not.toHaveBeenCalled();
  });

  it.each([
    ['text/plain', JSON.stringify(mutacion)],
    ['application/x-www-form-urlencoded', 'query=mutation%20%7B%20logout%20%7D'],
  ])('rechaza %s sin cabecera de preflight antes del resolver', async (tipo, cuerpo) => {
    const response = await request(app).post('/graphql')
      .set('Cookie', `sid=${idSesion}`)
      .set('Content-Type', tipo)
      .send(cuerpo);

    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(logout).not.toHaveBeenCalled();
  });

  it('no ejecuta mutaciones por GET', async () => {
    const response = await request(app).get('/graphql')
      .set('Cookie', `sid=${idSesion}`)
      .set('Apollo-Require-Preflight', 'true')
      .query(mutacion);

    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(logout).not.toHaveBeenCalled();
  });
});
