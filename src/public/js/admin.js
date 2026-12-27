/* =============================================================================
   Cafetería Origen — lógica del panel de administración
   ============================================================================= */
(function () {
  'use strict';

  var API = '/api';
  var usuario = null;
  var productosCache = {};
  var versionResumen = 0;
  var versionVentas = 0;
  var versionDiagnostico = 0;
  var versionProductos = 0;

  // Estado de la cola de barra.
  var intervaloColaBarra = null;
  var colaBarraCargando = false;
  var colaBarraMutandoId = null;
  var colaBarraSeleccionadoId = null;

  function $(sel) { return document.querySelector(sel); }
  function $$(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }

  function money(valor) {
    return Number(valor || 0).toLocaleString('es-AR', { style: 'currency', currency: 'ARS' });
  }

  function dineroExacto(valor) {
    if (typeof valor !== 'string' || !/^-?\d+(?:\.\d+)?$/.test(valor)) {
      throw new Error('El importe recibido no es válido.');
    }
    var negativo = valor.charAt(0) === '-';
    var partes = (negativo ? valor.slice(1) : valor).split('.');
    var entero = partes[0].replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    var decimales = (partes[1] || '').replace(/0+$/, '').padEnd(2, '0');
    return (negativo ? '-' : '') + '$\u00a0' + entero + ',' + decimales;
  }

  function cantidadExacta(valor) {
    if (typeof valor !== 'string' || !/^\d+$/.test(valor)) {
      throw new Error('La cantidad recibida no es válida.');
    }
    return valor;
  }

  function elemento(etiqueta, texto, clase) {
    var el = document.createElement(etiqueta);
    if (texto != null) el.textContent = String(texto);
    if (clase) el.className = clase;
    return el;
  }

  function crearTabla(tabla, encabezados) {
    tabla.replaceChildren();
    var cabeza = elemento('thead');
    var fila = elemento('tr');
    encabezados.forEach(function (titulo) {
      fila.appendChild(elemento('th', titulo.texto, titulo.clase));
    });
    cabeza.appendChild(fila);
    tabla.appendChild(cabeza);
    var cuerpo = elemento('tbody');
    tabla.appendChild(cuerpo);
    return cuerpo;
  }

  function agregarCeldas(fila, valores) {
    valores.forEach(function (valor) {
      fila.appendChild(elemento('td', valor.texto, valor.clase));
    });
  }

  function renderizarKpis(contenedor, kpis) {
    contenedor.replaceChildren();
    kpis.forEach(function (kpi) {
      var tarjeta = elemento('div', null, 'kpi');
      tarjeta.appendChild(elemento('div', kpi.label, 'kpi-label'));
      tarjeta.appendChild(elemento('div', kpi.value, 'kpi-value'));
      contenedor.appendChild(tarjeta);
    });
  }

  function api(url, opciones) {
    var metodo = opciones && opciones.method;
    var requiereCsrf = ['POST', 'PUT', 'PATCH', 'DELETE'].indexOf(metodo) !== -1;
    function enviar(token) {
      if (token) {
        var cabeceras = new Headers(opciones.headers || {});
        cabeceras.set('X-CSRF-Token', token);
        opciones = Object.assign({}, opciones, { headers: cabeceras });
      }
      return fetch(API + url, opciones).then(function (res) {
        return res.json().then(function (data) {
          return { ok: res.ok, status: res.status, data: data };
        });
      });
    }
    return requiereCsrf ? window.conTokenCsrf(enviar) : enviar();
  }

  function postJSON(url, cuerpo) {
    return api(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cuerpo || {}),
    });
  }

  function putJSON(url, cuerpo) {
    return api(url, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cuerpo || {}),
    });
  }

  function patchJSON(url, cuerpo) {
    return api(url, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cuerpo || {}),
    });
  }

  function feedback(el, mensaje, ok) {
    el.className = 'form-feedback ' + (ok ? 'is-ok' : 'is-error');
    el.textContent = mensaje;
  }

  /* ------------------------------------------------------------------ login */

  function iniciarSesion(evento) {
    evento.preventDefault();

    var caja = $('#login-feedback');
    caja.className = 'form-feedback';

    window.consultar(
      `mutation Login($usuario: String!, $contrasena: String!) {
        login(usuario: $usuario, contrasena: $contrasena) {
          id
          usuario
          rol
        }
      }`,
      {
        usuario: $('#login-usuario').value,
        contrasena: $('#login-password').value,
      },
    )
      .then(function (datos) {
        usuario = datos.login;
        mostrarPanel();
      })
      .catch(function (error) {
        feedback(
          caja,
          'No pudimos iniciar sesión: ' + (error.message || 'error desconocido'),
          false,
        );
      });
  }

    function cerrarSesion() {
    window.consultar(
      `mutation Logout {
        logout
      }`,
      {},
    )
      .then(function (datos) {
        if (!datos.logout) {
          alert('No se pudo cerrar sesión.');
          return;
        }

        detenerActualizacionColaBarra();
        usuario = null;
        $('#vista-login').hidden = false;
        $('#vista-panel').hidden = true;
        $('#admin-user').textContent = '';
      })
      .catch(function (error) {
        alert('No se pudo cerrar sesión: ' + (error.message || 'error'));
      });
  }

  function mostrarPanel() {
    $('#vista-login').hidden = true;
    $('#vista-panel').hidden = false;
    var adminUser = $('#admin-user');
    adminUser.replaceChildren(
      document.createTextNode('Sesión de '),
      elemento('strong', usuario.usuario),
      document.createTextNode(' · rol: '),
      elemento('strong', usuario.rol)
    );

    $('#panel-bienvenida').textContent = 'Hola, ' + usuario.usuario;
    configurarAccesoColaBarra();
    cargarTodo();
    if (window.location.pathname === '/barra.html' && tieneAccesoColaBarra()) {
      $('#tab-cola-barra').click();
    }
  }

  function cargarTodo() {
    cargarResumen();
    cargarPedidos();
    cargarProductos();
    cargarUsuarios();
  }

  /* ---------------------------------------------------------------- resumen */
  function cargarResumen() {
    var version = ++versionResumen;
    var usuarioActual = usuario;
    $('#kpis').replaceChildren(elemento('p', 'Cargando indicadores…'));
    $('#kpis-reportes').replaceChildren(elemento('p', 'Cargando indicadores…'));

    window.consultar(
      `query ResumenVentasAdmin {
        resumenVentasAdmin {
          facturado pedidos ticketPromedio
          masVendido { nombre unidades }
          cantidadPorTipo { tipo unidades }
        }
      }`,
      {},
    ).then(function (datos) {
      if (version !== versionResumen || usuario !== usuarioActual) return;
      var resumen = datos.resumenVentasAdmin;
      if (!resumen || !Array.isArray(resumen.cantidadPorTipo)) {
        throw new Error('El resumen recibido no es válido.');
      }
      var facturado = dineroExacto(resumen.facturado);
      var pedidos = cantidadExacta(resumen.pedidos);
      var promedio = dineroExacto(resumen.ticketPromedio);
      var mas = resumen.masVendido;
      if (mas !== null && (!mas || typeof mas.nombre !== 'string')) {
        throw new Error('El producto más vendido no es válido.');
      }
      var unidades = resumen.cantidadPorTipo.map(function (fila) {
        if (!fila || typeof fila.tipo !== 'string') {
          throw new Error('El tipo de producto no es válido.');
        }
        return fila.tipo + ': ' + cantidadExacta(fila.unidades);
      }).join(' · ') || '—';
      var masReportes = mas ? mas.nombre + ' (' + cantidadExacta(mas.unidades) + ')' : '—';

      renderizarKpis($('#kpis'), [
        { label: 'Facturación total', value: facturado },
        { label: 'Pedidos registrados', value: pedidos },
        { label: 'Producto más vendido', value: mas ? mas.nombre : '—' },
        { label: 'Unidades por tipo', value: unidades },
      ]);
      renderizarKpis($('#kpis-reportes'), [
        { label: 'Facturación', value: facturado },
        { label: 'Pedidos', value: pedidos },
        { label: 'Ticket promedio', value: promedio },
        { label: 'Más vendido', value: masReportes },
      ]);
    }).catch(function (error) {
      if (version !== versionResumen || usuario !== usuarioActual) return;
      var mensaje = 'No se pudieron cargar los indicadores: ' + (error.message || 'error');
      $('#kpis').replaceChildren(elemento('p', mensaje, 'form-feedback is-error'));
      $('#kpis-reportes').replaceChildren(elemento('p', mensaje, 'form-feedback is-error'));
    });
  }

  /* --------------------------------------------------------------- pedidos */

  /* --------------------------------------------------------------- pedidos */
  function tablaPedidos(tabla, filas, conAcciones) {
    if (!filas || filas.length === 0) {
      var cuerpoVacio = crearTabla(tabla, []);
      var filaVacia = elemento('tr');
      filaVacia.appendChild(elemento('td', 'No hay pedidos.', 'empty'));
      cuerpoVacio.appendChild(filaVacia);
      return;
    }

    var encabezados = [
      { texto: '#' }, { texto: 'Mesa' }, { texto: 'Estado' },
      { texto: 'Total', clase: 'num' }, { texto: 'Fecha' },
    ];
    if (conAcciones) encabezados.push({ texto: 'Acciones' });

    var cuerpo = crearTabla(tabla, encabezados);

    filas.forEach(function (p) {
      var fila = elemento('tr');
      var estadoActual = p.estado.toLowerCase();

      agregarCeldas(fila, [
        { texto: p.id },
        { texto: p.mesa ? p.mesa.numero : '—' },
      ]);

      var estado = elemento('td');
      estado.appendChild(
        elemento('span', estadoActual.replace('_', ' '), 'badge badge-' + estadoActual),
      );
      fila.appendChild(estado);

      agregarCeldas(fila, [
        { texto: money(p.total), clase: 'num' },
        { texto: new Date(p.creadoEn).toLocaleString('es-AR') },
      ]);

      if (conAcciones) {
        var acciones = elemento('td');
        var select = elemento('select', null, 'sel-estado');
        select.setAttribute('data-pedido', p.id);

        [
          { valor: 'PENDIENTE', texto: 'Pendiente' },
          { valor: 'EN_PREPARACION', texto: 'En preparación' },
          { valor: 'LISTO', texto: 'Listo' },
          { valor: 'ENTREGADO', texto: 'Entregado' },
          { valor: 'CANCELADO', texto: 'Cancelado' },
        ].forEach(function (e) {
          var opcion = elemento('option', e.texto);
          opcion.value = e.valor;
          opcion.selected = e.valor === p.estado;
          select.appendChild(opcion);
        });

        acciones.appendChild(select);
        fila.appendChild(acciones);
      }

      cuerpo.appendChild(fila);
    });
  }

  function cargarPedidos() {
    window.consultar(
      `query Pedidos {
        pedidos {
          id
          mesa {
            numero
          }
          estado
          total
          creadoEn
        }
      }`,
      {},
    )
      .then(function (datos) {
        var pedidos = datos.pedidos || [];
        tablaPedidos($('#tabla-pedidos'), pedidos, true);
        tablaPedidos($('#tabla-ultimos'), pedidos.slice(0, 5), false);
      })
      .catch(function (error) {
        alert('No se pudieron cargar los pedidos: ' + (error.message || 'error'));
      });
  }

  function cambiarEstado(evento) {
    var select = evento.target.closest('.sel-estado');
    if (!select) return;

    var id = select.getAttribute('data-pedido');

    window.consultar(
      `mutation CambiarEstadoPedido($id: ID!, $estado: EstadoPedido!) {
        cambiarEstadoPedido(id: $id, estado: $estado) {
          id
          estado
        }
      }`,
      {
        id: id,
        estado: select.value,
      },
    )
      .then(function () {
        cargarPedidos();
      })
      .catch(function (error) {
        alert('No se pudo cambiar el estado: ' + (error.message || 'error'));
        cargarPedidos();
      });
  }

  /* ----------------------------------------------------------- cola de barra */
  var CONSULTA_COLA_BARRA = `
  query ColaBarraAdmin {
    colaBarra(limit: 20) {
      id
      estado
      mesa {
        numero
      }
      items {
        cantidad
        subtotal
        producto {
          nombre
        }
      }
      total
      creadoEn
    }
  }
`;

  var MUTACION_CAMBIAR_ESTADO_COLA = `
  mutation CambiarEstadoPedidoBarra($id: ID!, $estado: EstadoPedido!) {
    cambiarEstadoPedido(id: $id, estado: $estado) {
      id
      estado
    }
  }
`;

  function mostrarFeedbackColaBarra(mensaje, ok) {
    var caja = $('#cola-barra-feedback');
    if (!caja) return;

    if (!mensaje) {
      caja.className = 'form-feedback';
      caja.textContent = '';
      return;
    }

    feedback(caja, mensaje, ok);
  }

  function formatearFechaCola(fecha) {
    if (!fecha) return 'Fecha no disponible';

    var valor = new Date(fecha);

    if (Number.isNaN(valor.getTime())) {
      return 'Fecha no disponible';
    }

    return valor.toLocaleString('es-AR');
  }

  function crearPedidoCola(pedido) {
    var tarjeta = elemento('article', null, 'cola-pedido');
    tarjeta.setAttribute('data-cola-pedido', pedido.id);
    tarjeta.setAttribute('data-estado', pedido.estado);

    if (String(pedido.id) === String(colaBarraSeleccionadoId)) {
      tarjeta.classList.add('is-selected');
    }

    var encabezado = elemento('div', null, 'cola-pedido-header');

    encabezado.appendChild(
      elemento('strong', 'Pedido #' + pedido.id, 'cola-pedido-titulo')
    );

    var etiquetasEstado = {
      PENDIENTE: 'Pendiente',
      EN_PREPARACION: 'En preparación'
    };

    encabezado.appendChild(
      elemento(
        'span',
        etiquetasEstado[pedido.estado] || pedido.estado,
        'badge badge-' + pedido.estado.toLowerCase()
      )
    );
    tarjeta.appendChild(encabezado);

    var datos = elemento('p', null, 'cola-pedido-datos');

    var mesa = pedido.mesa && pedido.mesa.numero != null
      ? 'Mesa ' + pedido.mesa.numero
      : 'Sin mesa';

    datos.textContent = mesa + ' · ' + formatearFechaCola(pedido.creadoEn);
    tarjeta.appendChild(datos);

    var lista = elemento('ul', null, 'cola-pedido-items');

    (pedido.items || []).forEach(function (item) {
      var producto = item.producto && item.producto.nombre
        ? item.producto.nombre
        : 'Producto';

      var fila = elemento('li', null, 'cola-pedido-item');

      fila.appendChild(
        elemento('span', item.cantidad + ' × ' + producto)
      );

      fila.appendChild(
        elemento('strong', money(item.subtotal))
      );

      lista.appendChild(fila);
    });

    tarjeta.appendChild(lista);

    var pie = elemento('div', null, 'cola-pedido-footer');

    pie.appendChild(
      elemento('strong', 'Total: ' + money(pedido.total), 'cola-pedido-total')
    );

    var boton = elemento(
      'button',
      pedido.estado === 'PENDIENTE'
        ? 'Comenzar preparación'
        : 'Marcar como listo',
      'btn-cola-accion'
    );

    boton.type = 'button';
    boton.setAttribute('data-cola-accion', 'cambiar-estado');
    boton.setAttribute('data-pedido', pedido.id);

    boton.disabled = !['PENDIENTE', 'EN_PREPARACION'].includes(pedido.estado);

    var acciones = elemento('div', null, 'cola-pedido-acciones');
    acciones.appendChild(boton);

    pie.appendChild(acciones);
    tarjeta.appendChild(pie);

    return tarjeta;
  }

  function renderizarColaBarra(pedidos) {
    var contenedor = $('#cola-barra-lista');
    if (!contenedor) return;

    contenedor.replaceChildren();

    if (!pedidos || pedidos.length === 0) {
      contenedor.appendChild(
        elemento('p', 'No hay pedidos pendientes ni en preparación.', 'empty')
      );

      colaBarraSeleccionadoId = null;
      return;
    }

    var existeSeleccion = pedidos.some(function (pedido) {
      return String(pedido.id) === String(colaBarraSeleccionadoId);
    });

    if (!existeSeleccion) {
      colaBarraSeleccionadoId = null;
    }

    pedidos.forEach(function (pedido) {
      contenedor.appendChild(crearPedidoCola(pedido));
    });
  }

  function tieneAccesoColaBarra() {
    var rol = String(usuario?.rol || '').toUpperCase();
    return rol === 'BARISTA' || rol === 'ADMIN';
  }

  async function cargarColaBarra() {
    if (!tieneAccesoColaBarra() || colaBarraCargando || colaBarraMutandoId) {
      return;
    }

    colaBarraCargando = true;

    try {
      var resultado = await window.consultar(CONSULTA_COLA_BARRA);

      if (resultado?.errors?.length) {
        throw new Error(resultado.errors[0].message);
      }

      var pedidos = resultado?.colaBarra;

      if (!Array.isArray(pedidos)) {
        throw new Error('No se pudo obtener la cola de barra.');
      }

      renderizarColaBarra(pedidos);
    } catch (error) {
      mostrarFeedbackColaBarra(
        error.message || 'No se pudo cargar la cola de barra.',
        false
      );
    } finally {
      colaBarraCargando = false;
    }
  }

  async function cambiarEstadoColaBarra(evento) {
    var boton = evento.target.closest('[data-cola-accion="cambiar-estado"]');

    if (!boton || !tieneAccesoColaBarra() || colaBarraMutandoId) {
      return;
    }

    var pedidoId = boton.dataset.pedido;
    var tarjeta = boton.closest('[data-cola-pedido]');
    var estadoActual = tarjeta?.dataset.estado;

    if (!pedidoId) return;

    var siguienteEstado;

    if (estadoActual === 'PENDIENTE') {
      siguienteEstado = 'EN_PREPARACION';
    } else if (estadoActual === 'EN_PREPARACION') {
      siguienteEstado = 'LISTO';
    } else {
      return;
    }

    colaBarraMutandoId = pedidoId;

    try {
      var resultado = await window.consultar(
        MUTACION_CAMBIAR_ESTADO_COLA,
        {
          id: pedidoId,
          estado: siguienteEstado
        }
      );

      if (resultado?.errors?.length) {
        throw new Error(resultado.errors[0].message);
      }

      if (!resultado?.cambiarEstadoPedido) {
        throw new Error('No se pudo actualizar el estado del pedido.');
      }

      mostrarFeedbackColaBarra('Estado del pedido actualizado.', true);
    } catch (error) {
      mostrarFeedbackColaBarra(
        error.message || 'No se pudo actualizar el pedido.',
        false
      );
    } finally {
      colaBarraMutandoId = null;
    }

    await cargarColaBarra();
  }

  function seleccionarPedidoColaBarra(evento) {
    var pedido = evento.target.closest('[data-cola-pedido]');

    if (!pedido) return;

    colaBarraSeleccionadoId = pedido.dataset.colaPedido;
  }

  function iniciarActualizacionColaBarra() {
    if (intervaloColaBarra || !tieneAccesoColaBarra()) return;

    cargarColaBarra();

    intervaloColaBarra = setInterval(function () {
      cargarColaBarra();
    }, 10000);
  }

  function detenerActualizacionColaBarra() {
    if (intervaloColaBarra) {
      clearInterval(intervaloColaBarra);
      intervaloColaBarra = null;
    }

    colaBarraSeleccionadoId = null;
  }

  function configurarAccesoColaBarra() {
    var tab = $('#tab-cola-barra');

    if (!tab) return;

    var tieneAcceso = tieneAccesoColaBarra();

    tab.hidden = !tieneAcceso;

    if (tieneAcceso) {
      iniciarActualizacionColaBarra();
    } else {
      detenerActualizacionColaBarra();
    }
  }

  /* ------------------------------------------------------------- productos */

  var TIPO_GRAPHQL_A_FORM = {
    EXPRESO: 'espresso',
    FILTRADO: 'filtrado',
    PASTELERIA: 'pasteleria',
  };

  var TIPO_FORM_A_GRAPHQL = {
    espresso: 'EXPRESO',
    filtrado: 'FILTRADO',
    pasteleria: 'PASTELERIA',
  };

  async function cargarProductos() {
    var version = ++versionProductos;
    var usuarioActual = usuario;
    var cursor = null;
    var ultimoId = 0;
    var productos = [];

    try {
      while (true) {
        var datos = await window.consultar(
          `query ProductosAdmin($despuesId: ID, $limit: Int!) {
            productosAdmin(despuesId: $despuesId, limit: $limit) {
              id
              nombre
              tipo
              variedad
              tamanio
              gramosCafe
              precioBase
              precioPorGramo
              descripcion
              precio
            }
          }`,
          { despuesId: cursor, limit: 20 },
        );
        if (version !== versionProductos || usuario !== usuarioActual) return;
        var pagina = datos.productosAdmin;
        if (!Array.isArray(pagina) || pagina.length > 20) {
          throw new Error('El listado de productos recibido no es válido.');
        }
        pagina.forEach(function (p) {
          var id = p && Number(p.id);
          if (
            !p ||
            typeof p.id !== 'string' ||
            !/^[1-9]\d*$/.test(p.id) ||
            !Number.isSafeInteger(id) ||
            id > 2147483647 ||
            id <= ultimoId ||
            typeof p.nombre !== 'string' ||
            typeof p.tipo !== 'string'
          ) {
            throw new Error('El listado de productos recibido no es válido.');
          }
          ultimoId = id;
          productos.push(p);
        });
        if (pagina.length < 20) break;
        cursor = String(ultimoId);
      }

      productosCache = {};

      var cuerpo = crearTabla($('#tabla-productos'), [
        { texto: '#' },
        { texto: 'Nombre' },
        { texto: 'Tipo' },
        { texto: 'Origen' },
        { texto: 'Precio', clase: 'num' },
        { texto: 'Acciones' },
      ]);

      productos.forEach(function (p) {
        productosCache[p.id] = p;

        var fila = elemento('tr');
        agregarCeldas(fila, [
          { texto: p.id },
          { texto: p.nombre },
          { texto: p.tipo },
          { texto: p.variedad || '—' },
          { texto: money(p.precio), clase: 'num' },
        ]);

        var acciones = elemento('td');
        var botonEditar = elemento('button', 'Editar', 'link');
        botonEditar.type = 'button';
        botonEditar.setAttribute('data-editar', p.id);
        acciones.appendChild(botonEditar);

        acciones.appendChild(document.createTextNode(' '));

        var botonBorrar = elemento('button', 'Borrar', 'link-danger');
        botonBorrar.type = 'button';
        botonBorrar.setAttribute('data-borrar', p.id);
        acciones.appendChild(botonBorrar);

        fila.appendChild(acciones);
        cuerpo.appendChild(fila);
      });
    } catch (error) {
      if (version !== versionProductos || usuario !== usuarioActual) return;
      feedback(
        $('#producto-feedback'),
        'No se pudieron cargar los productos: ' + (error.message || 'error'),
        false,
      );
    }
  }

  function editarProducto(id) {
    var p = productosCache[id];
    if (!p) return;
    $('#producto-id').value = p.id;
    $('#p-nombre').value = p.nombre;
    $('#p-tipo').value = TIPO_GRAPHQL_A_FORM[p.tipo] || 'espresso';
    $('#p-variedad').value = p.variedad || '';
    $('#p-tamano').value = p.tamanio || '';
    $('#p-gramos').value = p.gramosCafe != null ? String(p.gramosCafe) : '';
    $('#p-precio-base').value = p.precioBase != null ? String(p.precioBase) : '0';
    $('#p-precio-gramo').value = p.precioPorGramo != null ? String(p.precioPorGramo) : '0';
    $('#p-descripcion').value = p.descripcion != null ? String(p.descripcion) : '';
  }

  function manejarAccionProducto(evento) {
    var botonEditar = evento.target.closest('[data-editar]');
    if (botonEditar) {
      editarProducto(botonEditar.getAttribute('data-editar'));
      return;
    }
    borrarProducto(evento);
  }

  function guardarProducto(evento) {
    evento.preventDefault();
    var caja = $('#producto-feedback');
    var id = $('#producto-id').value;
    var tipoForm = $('#p-tipo').value;
    var tipoGraphql = TIPO_FORM_A_GRAPHQL[tipoForm] || tipoForm;
    var gramosTexto = $('#p-gramos').value;

    var input = {
      nombre: $('#p-nombre').value,
      tipo: tipoGraphql,
      variedad: $('#p-variedad').value || null,
      tamanio: $('#p-tamano').value || null,
      gramosCafe: gramosTexto === '' ? null : Number(gramosTexto),
      precioBase: $('#p-precio-base').value === '' ? '0.00' : $('#p-precio-base').value,
      precioPorGramo: $('#p-precio-gramo').value === '' ? '0.00' : $('#p-precio-gramo').value,
      descripcion: $('#p-descripcion').value,
    };

    var peticion = id
      ? window.consultar(
        `mutation ActualizarProductoAdmin($id: ID!, $input: DatosProductoAdminInput!) {
          actualizarProductoAdmin(id: $id, input: $input) {
            id
          }
        }`,
        { id: id, input: input },
      )
      : window.consultar(
        `mutation CrearProductoAdmin($input: DatosProductoAdminInput!) {
          crearProductoAdmin(input: $input) {
            id
          }
        }`,
        { input: input },
      );

    peticion.then(function (datos) {
      var guardado = id ? datos && datos.actualizarProductoAdmin : datos && datos.crearProductoAdmin;
      if (!guardado || !guardado.id) {
        throw new Error('El servidor no confirmó el guardado del producto.');
      }
      feedback(caja, 'Producto guardado correctamente.', true);
      $('#form-producto').reset();
      $('#producto-id').value = '';
      cargarProductos();
    }).catch(function (error) {
      feedback(caja, 'No se pudo guardar: ' + (error.message || 'error desconocido'), false);
    });
  }

  function borrarProducto(evento) {
    var btn = evento.target.closest('[data-borrar]');
    if (!btn) return;
    var id = btn.getAttribute('data-borrar');
    if (!confirm('¿Borrar el producto #' + id + '?')) return;

    window.consultar(
      `mutation DesactivarProductoAdmin($id: ID!) {
        desactivarProductoAdmin(id: $id)
      }`,
      { id: id },
    ).then(function (datos) {
      if (!datos || datos.desactivarProductoAdmin !== true) {
        throw new Error('El servidor no confirmó la baja del producto.');
      }
      cargarProductos();
    }).catch(function (error) {
      alert('No se pudo borrar: ' + (error.message || 'error'));
    });
  }

  function limpiarFormularioProducto() {
    $('#form-producto').reset();
    $('#producto-id').value = '';
  }

  /* ---------------------------------------------------------------- upload */
  function subirArchivo(evento) {
    evento.preventDefault();
    var caja = $('#upload-feedback');
    var input = $('#archivo-subida');
    if (!input.files || !input.files[0]) {
      feedback(caja, 'Elegí un archivo primero.', false);
      return;
    }

    var archivo = input.files[0];
    var lector = new FileReader();

    lector.onload = function () {
      var base64 = String(lector.result).split(',')[1] || '';
      postJSON('/admin/imagenes', {
        nombre: archivo.name,
        contenidoBase64: base64,
      }).then(function (resp) {
        if (!resp.ok) {
          feedback(caja, 'No se pudo subir: ' + (resp.data.error || 'error desconocido'), false);
          return;
        }
        feedback(caja, 'Archivo subido a ' + resp.data.url, true);
      }).catch(function (error) {
        feedback(caja, 'No se pudo subir: ' + (error.message || 'error desconocido'), false);
      });
    };

    lector.onerror = function () {
      feedback(caja, 'No se pudo leer el archivo.', false);
    };
    lector.readAsDataURL(archivo);
  }

  /* -------------------------------------------------------------- reportes */
  async function consultarVentas() {
    var caja = $('#reporte-feedback');
    var variedad = $('#reporte-variedad').value;
    var version = ++versionVentas;
    var usuarioActual = usuario;
    var cursor = null;
    var ultimoId = 0;
    var ventas = [];
    var tabla = $('#tabla-ventas');

    caja.className = 'form-feedback';
    caja.textContent = 'Consultando…';
    tabla.replaceChildren();

    try {
      while (true) {
        var datos = await window.consultar(
          `query VentasVariedadAdmin($variedad: String!, $despuesProductoId: ID, $limit: Int!) {
            ventasVariedadAdmin(variedad: $variedad, despuesProductoId: $despuesProductoId, limit: $limit) {
              productoId variedad nombre unidades total
            }
          }`,
          { variedad: variedad, despuesProductoId: cursor, limit: 20 },
        );
        if (version !== versionVentas || usuario !== usuarioActual) return;
        var pagina = datos.ventasVariedadAdmin;
        if (!Array.isArray(pagina) || pagina.length > 20) {
          throw new Error('El reporte recibido no es válido.');
        }
        pagina.forEach(function (venta) {
          var id = venta && Number(venta.productoId);
          if (!venta || typeof venta.productoId !== 'string' ||
              !/^[1-9]\d*$/.test(venta.productoId) || !Number.isSafeInteger(id) ||
              id > 2147483647 || id <= ultimoId || venta.variedad !== variedad ||
              typeof venta.nombre !== 'string') {
            throw new Error('El reporte recibido no es válido.');
          }
          cantidadExacta(venta.unidades);
          dineroExacto(venta.total);
          ultimoId = id;
          ventas.push(venta);
        });
        if (pagina.length < 20) break;
        cursor = String(ultimoId);
      }

      var cuerpo = crearTabla(tabla, [
        { texto: 'Origen' }, { texto: 'Producto' },
        { texto: 'Unidades', clase: 'num' }, { texto: 'Total', clase: 'num' },
      ]);
      ventas.forEach(function (v) {
        var fila = elemento('tr');
        agregarCeldas(fila, [
          { texto: v.variedad }, { texto: v.nombre },
          { texto: v.unidades, clase: 'num' }, { texto: dineroExacto(v.total), clase: 'num' },
        ]);
        cuerpo.appendChild(fila);
      });
      feedback(caja, 'Consulta realizada.', true);
    } catch (error) {
      if (version !== versionVentas || usuario !== usuarioActual) return;
      tabla.replaceChildren();
      feedback(caja, 'Error: ' + (error.message || 'desconocido'), false);
    }
  }

  /* -------------------------------------------------------------- usuarios */
  function cargarUsuarios() {
    window.consultar(
      `query Usuarios {
      usuarios {
        id
        usuario
        rol
      }
    }`,
      {},
    )
      .then(function (datos) {
        var usuarios = datos.usuarios || [];
        var cuerpo = crearTabla($('#tabla-usuarios'), [
          { texto: '#' },
          { texto: 'Usuario' },
          { texto: 'Rol' },
          { texto: 'Acciones' },
        ]);

        usuarios.forEach(function (u) {
          var fila = elemento('tr');
          var rolActual = u.rol.toLowerCase();

          agregarCeldas(fila, [
            { texto: u.id },
            { texto: u.usuario },
          ]);

          var rol = elemento('td');
          rol.appendChild(
            elemento(
              'span',
              rolActual,
              'badge' + (rolActual === 'admin' ? ' badge-admin' : ''),
            ),
          );
          fila.appendChild(rol);

          var acciones = elemento('td');
          var select = elemento('select', null, 'sel-rol');
          select.setAttribute('data-usuario', u.id);

          ['cliente', 'mozo', 'barista', 'admin'].forEach(function (r) {
            var opcion = elemento('option', r);
            opcion.value = r;
            opcion.selected = r === rolActual;
            select.appendChild(opcion);
          });

          acciones.appendChild(select);
          fila.appendChild(acciones);
          cuerpo.appendChild(fila);
        });
      })
      .catch(function (error) {
        alert('No se pudieron cargar los usuarios: ' + (error.message || 'error'));
      });
  }

  function cambiarRol(evento) {
    var select = evento.target.closest('.sel-rol');
    if (!select) return;

    var id = select.getAttribute('data-usuario');

    window.consultar(
      `mutation CambiarRol($usuarioId: ID!, $rol: Rol!) {
      cambiarRol(usuarioId: $usuarioId, rol: $rol) {
        id
        usuario
        rol
      }
    }`,
      {
        usuarioId: id,
        rol: select.value.toUpperCase(),
      },
    )
      .then(function () {
        cargarUsuarios();
      })
      .catch(function (error) {
        alert('No se pudo actualizar el rol: ' + (error.message || 'error'));
        cargarUsuarios();
      });
  }

  /* ----------------------------------------------------------- herramientas */
  function cambiarPassword(evento) {
    evento.preventDefault();

    var caja = $('#password-feedback');
    var campo = $('#nueva-password');
    var nueva = campo.value;
    var usuarioActual = usuario;
    var boton = $('#form-password').querySelector('button[type="submit"]');
    if (boton.disabled) return;
    boton.disabled = true;

    window.consultar(
      `mutation CambiarMiContrasena($nueva: String!) {
        cambiarMiContrasena(nueva: $nueva)
      }`,
      { nueva: nueva },
    ).then(function (datos) {
      if (usuario !== usuarioActual) return;
      if (!datos || datos.cambiarMiContrasena !== true) {
        throw new Error('El servidor no confirmó el cambio.');
      }
      feedback(caja, 'Contraseña actualizada.', true);
      if (campo.value === nueva) campo.value = '';
    }).catch(function (error) {
      if (usuario !== usuarioActual) return;
      feedback(caja, 'No se pudo cambiar: ' + (error.message || 'error desconocido'), false);
    }).finally(function () {
      boton.disabled = false;
    });
  }
  function probarConexion(evento) {
    evento.preventDefault();

    var salida = $('#salida-conexion');
    salida.textContent = 'Probando…';

    window.consultar(
      `mutation ProbarConexion($host: String!) {
      probarConexion(host: $host)
    }`,
      {
        host: $('#conexion-host').value,
      },
    )
      .then(function (datos) {
        salida.textContent = datos.probarConexion
          ? 'Conexión exitosa.'
          : 'No se pudo establecer la conexión.';
      })
      .catch(function (error) {
        salida.textContent =
          'Error: ' + (error.message || 'No se pudo probar la conexión.');
      });
  }

  function verDiagnostico() {
    var salida = $('#salida-diagnostico');
    var version = ++versionDiagnostico;
    var usuarioActual = usuario;
    salida.textContent = 'Cargando…';
    window.consultar(
      `query DiagnosticoAdmin {
        diagnosticoAdmin { mensaje version }
      }`,
      {},
    ).then(function (datos) {
      if (version !== versionDiagnostico || usuario !== usuarioActual) return;
      var diagnostico = datos.diagnosticoAdmin;
      if (!diagnostico || typeof diagnostico.mensaje !== 'string' || typeof diagnostico.version !== 'string') {
        throw new Error('El diagnóstico recibido no es válido.');
      }
      salida.textContent = JSON.stringify(diagnostico, null, 2);
    }).catch(function (error) {
      if (version !== versionDiagnostico || usuario !== usuarioActual) return;
      salida.textContent = 'Error: ' + (error.message || 'No se pudo obtener el diagnóstico.');
    });
  }

  /* ------------------------------------------------------------------ tabs */
  function activarTab(evento) {
    var tab = evento.target.closest('.tab');
    if (!tab) return;
    var vista = tab.getAttribute('data-vista');
    if (vista === 'cola-barra' && !tieneAccesoColaBarra()) return;
    $$('.tab').forEach(function (t) { t.classList.remove('is-active'); });
    tab.classList.add('is-active');
    $$('.tab-panel').forEach(function (p) {
      p.classList.toggle('is-active', p.getAttribute('data-panel') === vista);
    });
    if (vista === 'cola-barra') cargarColaBarra();
  }

  /* ------------------------------------------------------------------ init */
  function init() {
    var params = new URLSearchParams(window.location.search);
    var objetivo = params.get('vista');
    if (objetivo) {
      $('#panel-bienvenida').textContent = 'Panel ' + objetivo;
    }

    $('#form-login').addEventListener('submit', iniciarSesion);
    $('#btn-logout').addEventListener('click', cerrarSesion);
    $('#btn-refrescar').addEventListener('click', cargarTodo);
    $('#tabs').addEventListener('click', activarTab);
    $('#btn-refrescar-cola').addEventListener('click', cargarColaBarra);
    $('#cola-barra-lista').addEventListener('click', seleccionarPedidoColaBarra);
    $('#cola-barra-lista').addEventListener('click', cambiarEstadoColaBarra);
    $('#tabla-pedidos').addEventListener('change', cambiarEstado);
    $('#tabla-productos').addEventListener('click', manejarAccionProducto);
    $('#form-producto').addEventListener('submit', guardarProducto);
    $('#btn-limpiar-producto').addEventListener('click', limpiarFormularioProducto);
    $('#form-upload').addEventListener('submit', subirArchivo);
    $('#form-password').addEventListener('submit', cambiarPassword);
    $('#btn-reporte-variedad').addEventListener('click', consultarVentas);
    $('#tabla-usuarios').addEventListener('change', cambiarRol);
    $('#form-conexion').addEventListener('submit', probarConexion);
    $('#btn-diagnostico').addEventListener('click', verDiagnostico);

    // ¿Ya hay sesión?
    window.consultar(
      `query Yo {
        yo {
          id
          usuario
          rol
        }
      }`,
      {},
    )
      .then(function (datos) {
        if (datos.yo) {
          usuario = datos.yo;
          mostrarPanel();
        }
      })
      .catch(function () {
        // Si no hay sesión, se mantiene visible el formulario de login.
      });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();