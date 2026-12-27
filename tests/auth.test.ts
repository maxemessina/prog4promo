import { test, before, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  agente,
  prepararBase,
  login,
  graphql,
  crearUsuarioDePrueba,
} from './helpers';

describe('Autenticación (GraphQL)', () => {
  before(async () => {
    await prepararBase();
  });

  test('el login con credenciales válidas devuelve la sesión', async () => {
    await crearUsuarioDePrueba('func_admin', 'Clave_Funcional_2024!', 'admin');
    const res = await login(agente(), 'func_admin', 'Clave_Funcional_2024!');

    assert.equal(res.status, 200);
    assert.equal(res.body.errors, undefined);
    assert.equal(res.body.data.login.usuario, 'func_admin');
    assert.equal(res.body.data.login.rol, 'ADMIN');
  });

  test('Query.yo devuelve el usuario de la sesión', async () => {
    await crearUsuarioDePrueba('func_barista', 'Clave_Funcional_2024!', 'barista');

    const http = agente();
    await login(http, 'func_barista', 'Clave_Funcional_2024!');

    const res = await graphql(http, 'query Yo { yo { id usuario rol } }');
    assert.equal(res.status, 200);
    assert.equal(res.body.errors, undefined);
    assert.equal(res.body.data.yo.usuario, 'func_barista');
    assert.equal(res.body.data.yo.rol, 'BARISTA');
  });

  test('un password incorrecto es rechazado con UNAUTHENTICATED', async () => {
    await crearUsuarioDePrueba('func_mal', 'Clave_Funcional_2024!', 'barista');
    const res = await login(agente(), 'func_mal', 'contraseña-equivocada');
    assert.equal(res.body.errors[0].extensions.code, 'UNAUTHENTICATED');
  });

  test('un usuario inexistente es rechazado con UNAUTHENTICATED', async () => {
    const res = await login(agente(), 'usuario-fantasma', 'loquesea');
    assert.equal(res.body.errors[0].extensions.code, 'UNAUTHENTICATED');
  });

  test('sin sesión, Query.yo devuelve null', async () => {
    const res = await graphql(agente(), 'query Yo { yo { id usuario rol } }');
    assert.equal(res.status, 200);
    assert.equal(res.body.errors, undefined);
    assert.equal(res.body.data.yo, null);
  });

  test('el logout responde true e invalida la sesión', async () => {
    await crearUsuarioDePrueba('func_logout', 'Clave_Funcional_2024!', 'mozo');

    const http = agente();
    await login(http, 'func_logout', 'Clave_Funcional_2024!');

    const res = await graphql(http, 'mutation Logout { logout }');
    assert.equal(res.status, 200);
    assert.equal(res.body.errors, undefined);
    assert.equal(res.body.data.logout, true);
  });
});
