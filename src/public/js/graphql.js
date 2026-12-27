(function () {
  'use strict';

  var colaProtegida = Promise.resolve();

  async function enviarGraphql(operacion, variables, token) {
    var cabeceras = { 'Content-Type': 'application/json' };
    if (token) cabeceras['X-CSRF-Token'] = token;

    var respuesta;
    try {
      respuesta = await fetch('/graphql', {
        method: 'POST',
        headers: cabeceras,
        credentials: 'same-origin',
        cache: 'no-store',
        body: JSON.stringify({ query: operacion, variables: variables || {} }),
      });
    } catch {
      throw new Error('No se pudo conectar con el servidor.');
    }

    var resultado;
    try {
      resultado = await respuesta.json();
    } catch {
      throw new Error('El servidor devolvió una respuesta no válida.');
    }

    if (!respuesta.ok) {
      throw new Error('No se pudo completar la operación.');
    }
    if (resultado.errors && resultado.errors.length > 0) {
      var mensaje = resultado.errors[0].message;
      throw new Error(
        typeof mensaje === 'string' && mensaje
          ? mensaje
          : 'No se pudo completar la operación GraphQL.',
      );
    }
    if (!resultado.data) {
      throw new Error('La respuesta GraphQL no contiene datos.');
    }
    return resultado.data;
  }

  async function obtenerTokenCsrf() {
    var datos;
    try {
      datos = await enviarGraphql('query TokenCsrf { tokenCsrf }', {});
    } catch {
      throw new Error('No se pudo obtener el token de seguridad.');
    }
    if (typeof datos.tokenCsrf !== 'string' || !datos.tokenCsrf) {
      throw new Error('La respuesta del token de seguridad no es válida.');
    }
    return datos.tokenCsrf;
  }

  function conTokenCsrf(accion) {
    var operacion = colaProtegida.then(async function () {
      var token = await obtenerTokenCsrf();
      return accion(token);
    });
    colaProtegida = operacion.then(function () {}, function () {});
    return operacion;
  }

  function consultar(operacion, variables) {
    if (typeof operacion !== 'string' || !operacion.trim()) {
      return Promise.reject(new Error('La operación GraphQL es obligatoria.'));
    }
    if (/^\s*mutation\b/.test(operacion)) {
      return conTokenCsrf(function (token) {
        return enviarGraphql(operacion, variables, token);
      });
    }
    return enviarGraphql(operacion, variables);
  }

  function subirImagenAdmin(cuerpo) {
    return conTokenCsrf(async function (token) {
      var respuesta = await fetch('/api/admin/imagenes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': token,
        },
        credentials: 'same-origin',
        body: JSON.stringify(cuerpo || {}),
      });
      var data = await respuesta.json();
      return { ok: respuesta.ok, status: respuesta.status, data: data };
    });
  }

  window.consultar = consultar;
  window.conTokenCsrf = conTokenCsrf;
  window.subirImagenAdmin = subirImagenAdmin;
})();
