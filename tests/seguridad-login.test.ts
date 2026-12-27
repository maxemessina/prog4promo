import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  agente,
  prepararBase,
  login,
  graphql,
  crearUsuarioDePrueba,
  limpiarDatosDePrueba,
} from './helpers';

describe('Seguridad · Login (GraphQL)', () => {
  before(async () => {
    await prepararBase();
  });

  after(async () => {
    await limpiarDatosDePrueba();
  });

  test('los mensajes de login son genéricos (sin enumeración de usuarios)', async () => {
    await crearUsuarioDePrueba('sec_enum', 'Sec_Clave_2024!', 'barista');

    const inexistente = await login(agente(), 'usuario-que-no-existe-xyz', 'x');
    const contrasenaIncorrecta = await login(agente(), 'sec_enum', 'contraseña-equivocada');

    assert.equal(inexistente.body.errors[0].extensions.code, 'UNAUTHENTICATED');
    assert.equal(contrasenaIncorrecta.body.errors[0].extensions.code, 'UNAUTHENTICATED');
    assert.equal(
      inexistente.body.errors[0].message,
      contrasenaIncorrecta.body.errors[0].message,
      'Los mensajes no deben distinguir entre usuario inexistente y contraseña incorrecta.',
    );
  });

  test('el login NO acepta el bypass con payload SQL', async () => {
    const http = agente();
    const res = await login(http, "' OR 1=1 --", 'cualquiera');

    assert.equal(res.body.data, null);
    assert.equal(res.body.errors[0].extensions.code, 'UNAUTHENTICATED');

    const yo = await graphql(http, 'query Yo { yo { id } }');
    assert.equal(yo.body.data.yo, null, 'No debe quedar sesión abierta tras un login inyectado.');
  });

  test('el login NO acepta el payload que comenta la contraseña', async () => {
    const res = await login(agente(), "admin'--", 'cualquiera');
    assert.equal(res.body.data, null);
    assert.equal(res.body.errors[0].extensions.code, 'UNAUTHENTICATED');
  });
});
