import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

import { entregarTokenCsrf, verificarCsrf } from '../src/middleware/sesion';

describe('Compatibilidad del middleware CSRF del TP4', () => {
  it('conserva el rechazo y permite una peticion con cookie y token validos', async () => {
    const app = express();
    const accion = vi.fn((_req, res: express.Response) => res.status(204).end());
    app.use(express.json());
    app.get('/token', entregarTokenCsrf);
    app.post('/accion', verificarCsrf, accion);
    const agente = request.agent(app);

    const sinToken = await agente.post('/accion').send({});
    expect(sinToken.status).toBe(403);
    expect(sinToken.body.error).toMatch(/CSRF/);
    expect(accion).not.toHaveBeenCalled();

    const csrf = await agente.get('/token');
    expect(csrf.status).toBe(200);
    const conToken = await agente.post('/accion').set('X-CSRF-Token', csrf.body.token).send({});
    expect(conToken.status).toBe(204);
    expect(accion).toHaveBeenCalledTimes(1);

    const origenAjeno = await agente.post('/accion')
      .set('Origin', 'https://origen-invalido.example')
      .set('X-CSRF-Token', csrf.body.token)
      .send({});
    expect(origenAjeno.status).toBe(403);
    expect(accion).toHaveBeenCalledTimes(1);
  });
});
