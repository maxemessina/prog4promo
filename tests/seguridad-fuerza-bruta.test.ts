import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  agente,
  login,
  prepararBase,
  crearUsuarioDePrueba,
  limpiarDatosDePrueba,
} from './helpers';

describe('Seguridad · Fuerza bruta (GraphQL)', () => {
  before(async () => {
    await prepararBase();
  });

  after(async () => {
    await limpiarDatosDePrueba();
  });

  test('el login bloquea o limita los intentos repetidos', async () => {
    await crearUsuarioDePrueba('sec_brute', 'Sec_Clave_2024!', 'barista');

    const INTENTOS = 10;
    let bloqueado = false;
    let codigoBloqueo: string | null = null;
    const http = agente();

    for (let i = 0; i < INTENTOS; i++) {
      const res = await login(http, 'sec_brute', `intento-fallido-${i}`);
      const codigo = res.body?.errors?.[0]?.extensions?.code ?? null;

      if (codigo !== 'UNAUTHENTICATED') {
        bloqueado = true;
        codigoBloqueo = codigo;
        break;
      }
    }

    assert.ok(
      bloqueado,
      `La API aceptó ${INTENTOS} intentos de login fallidos seguidos sin bloquear ni limitar nada.`,
    );
    assert.equal(
      codigoBloqueo,
      'TOO_MANY_REQUESTS',
      `El bloqueo respondió ${codigoBloqueo}; se espera TOO_MANY_REQUESTS.`,
    );
  });

  test('el login correcto responde adecuadamente bajo bloqueo activo', async () => {
    const res = await login(agente(), 'sec_brute', 'Sec_Clave_2024!');
    const codigo = res.body?.errors?.[0]?.extensions?.code;

    assert.ok(
      res.body?.data?.login != null || codigo === 'TOO_MANY_REQUESTS',
      `El login con contraseña correcta devolvió una respuesta inesperada: ${JSON.stringify(res.body)}`,
    );
  });
});
