(function () {
  'use strict';

  var solicitudTokenCsrf = null;

  async function obtenerTokenCsrf() {
    if (!solicitudTokenCsrf) {
      solicitudTokenCsrf = fetch('/api/csrf-token', {
        method: 'GET',
        cache: 'no-store',
        credentials: 'same-origin',
      })
        .then(async function (respuesta) {
          if (!respuesta.ok) {
            throw new Error('No se pudo obtener el token de seguridad.');
          }

          var datos = await respuesta.json();

          if (!datos || typeof datos.token !== 'string' || !datos.token) {
            throw new Error('La respuesta del token de seguridad no es válida.');
          }

          return datos.token;
        })
        .catch(function (error) {
          solicitudTokenCsrf = null;
          throw error;
        });
    }

    return solicitudTokenCsrf;
  }

  async function consultar(operacion, variables) {
    if (typeof operacion !== 'string' || !operacion.trim()) {
      throw new Error('La operación GraphQL es obligatoria.');
    }

    var esMutacion = /^\s*mutation\b/.test(operacion);
    var cabeceras = {
      'Content-Type': 'application/json',
    };

    if (esMutacion) {
      var token = await obtenerTokenCsrf();
      cabeceras['X-CSRF-Token'] = token;
    }

    var respuesta;

    try {
      respuesta = await fetch('/graphql', {
        method: 'POST',
        headers: cabeceras,
        credentials: 'same-origin',
        body: JSON.stringify({
          query: operacion,
          variables: variables || {},
        }),
      });
    } catch {
      throw new Error('No se pudo conectar con el servidor.');
    } finally {
      if (esMutacion) solicitudTokenCsrf = null;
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

  window.consultar = consultar;
})();