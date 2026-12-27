import { GraphQLError } from 'graphql';
import { z } from 'zod';

import { NOTAS_ORIGEN } from '../../catalogo';
import { emitirTokenCsrf } from '../../middleware/sesion';
import { listar as listarComentarios } from '../../services/comentarios.service';
import { listar as listarUsuarios } from '../../services/usuarios.service';
import { obtenerDiagnostico } from '../../services/diagnostico.service';
import {
  listarFilasCola,
  listarFilasConRelaciones,
  obtenerFilasConRelaciones,
} from '../../services/pedidos.service';
import {
  cantidadVendidaPorTipoExacta,
  facturacion,
  masVendido,
  reportePorOrigen as obtenerReportePorOrigen,
  ticketPromedio,
  ventasPorVariedadPaginadas,
} from '../../services/reportes.service';
import type { Variedad } from '../../tipos';
import type { ContextoGraphql } from '../contexto';
import type {
  Producto,
  QueryResolvers,
  Rol as RolGraphql,
} from '../generated/resolvers-types';
import { TipoProducto } from '../generated/resolvers-types';
import {
  listar as listarProductos,
  listarAdminPaginado,
  obtener as obtenerProducto,
} from '../../services/catalogo.service';
import { mapearEstadoFiltro, mapearPedidos, mapearTipoProducto } from '../mapeadores/pedidos';
import {
  mapearProductoAdministrable,
  parsearIdProductoAdmin,
  requerirAdminProductos,
} from '../validacion/productos-admin';

const fechaReporteSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((fecha) => {
  const [anio, mes, dia] = fecha.split('-').map(Number);
  const fechaUtc = new Date(Date.UTC(anio, mes - 1, dia));
  return (
    fechaUtc.getUTCFullYear() === anio &&
    fechaUtc.getUTCMonth() === mes - 1 &&
    fechaUtc.getUTCDate() === dia
  );
}).nullish();

function mapProductoGraphql(producto: Awaited<ReturnType<typeof listarProductos>>[number]): Producto {
  let tipo: TipoProducto;

  switch (producto.tipo) {
    case 'espresso':
      tipo = TipoProducto.Expreso;
      break;
    case 'filtrado':
      tipo = TipoProducto.Filtrado;
      break;
    case 'pasteleria':
      tipo = TipoProducto.Pasteleria;
      break;
    default:
      throw new GraphQLError('Datos internos inconsistentes.', {
        extensions: { code: 'INTERNAL_SERVER_ERROR' },
      });
  }

  return {
    id: String(producto.id),
    tipo,
    nombre: producto.nombre,
    tamanio: producto.tamano,
    gramosCafe: producto.gramos,
    variedad: producto.variedad === null
      ? null
      : {
        nombre: producto.variedad,
        descripcion: NOTAS_ORIGEN[producto.variedad as Variedad],
      },
    precio: producto.precio,
  };
}
const tipoProductoGraphql = {
  espresso: TipoProducto.Expreso,
  filtrado: TipoProducto.Filtrado,
  pasteleria: TipoProducto.Pasteleria,
} as const;

const tokensCsrfPorSolicitud = new WeakMap<ContextoGraphql, string>();

function requerirAdminReportes(contexto: ContextoGraphql): void {
  const usuario = contexto.sesion?.usuario;
  if (!usuario) {
    throw new GraphQLError('Debés iniciar sesión para consultar los reportes', {
      extensions: { code: 'UNAUTHENTICATED' },
    });
  }
  if (usuario.rol !== 'admin') {
    throw new GraphQLError('No tenés permisos para consultar los reportes', {
      extensions: { code: 'FORBIDDEN' },
    });
  }
}

export const queryResolvers = {
  tokenCsrf: (_parent, _args, contexto) => {
    contexto.res.set('Cache-Control', 'no-store');
    let token = tokensCsrfPorSolicitud.get(contexto);
    if (!token) {
      token = emitirTokenCsrf(contexto.req, contexto.res);
      tokensCsrfPorSolicitud.set(contexto, token);
    }
    return token;
  },

  productos: async (_parent, { filtro, limit }) => {
    const limite = limit ?? 20;

    if (!Number.isInteger(limite) || limite < 1 || limite > 100) {
      throw new GraphQLError('El límite no es válido.', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }

    const tipos = {
      [TipoProducto.Expreso]: 'espresso',
      [TipoProducto.Filtrado]: 'filtrado',
      [TipoProducto.Pasteleria]: 'pasteleria',
    } as const;

    const tipo = filtro?.tipo == null ? undefined : tipos[filtro.tipo];

    if (filtro?.tipo != null && !tipo) {
      throw new GraphQLError('El tipo de producto no es válido.', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }

    const origen = filtro?.origen?.trim();

    if (origen && !['Brasil', 'Colombia', 'Etiopía'].includes(origen)) {
      throw new GraphQLError('El origen no es válido.', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }

    if (
      filtro?.precioMax != null &&
      (!Number.isInteger(filtro.precioMax) || filtro.precioMax < 0)
    ) {
      throw new GraphQLError('El precio máximo no es válido.', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }

    const productos = await listarProductos({
      tipo,
      variedad: origen || undefined,
      q: filtro?.texto?.trim() || undefined,
      precioMax: filtro?.precioMax ?? undefined,
    });

    return productos
      .slice(0, limite)
      .map(mapProductoGraphql);
  },

  producto: async (_parent, { id }) => {
    const idNumerico = Number(id);

    if (
      !/^[1-9]\d*$/.test(id) ||
      !Number.isSafeInteger(idNumerico) ||
      idNumerico > 2147483647
    ) {
      throw new GraphQLError('El identificador del producto no es válido.', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }

    const producto = await obtenerProducto(idNumerico);

    return producto ? mapProductoGraphql(producto) : null;
  },

  pedido: async (_parent, { id }) => {
    if (!/^\d+$/.test(id)) {
      throw new GraphQLError('El identificador del pedido no es válido.', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }

    const pedidoId = Number(id);
    if (
      !Number.isSafeInteger(pedidoId) ||
      pedidoId <= 0 ||
      pedidoId > 2147483647
    ) {
      throw new GraphQLError('El identificador del pedido no es válido.', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }

    const rows = await obtenerFilasConRelaciones(pedidoId);

    if (rows.length === 0) {
      throw new GraphQLError('Pedido no encontrado.', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    return mapearPedidos(rows)[0];
  },

  pedidos: async (_parent, { mesaId, estado, limit }, contexto) => {
    if (!contexto.sesion) {
      throw new GraphQLError('Necesitás iniciar sesión.', {
        extensions: { code: 'UNAUTHENTICATED' },
      });
    }

    const rol = contexto.sesion.usuario.rol;
    if (rol !== 'barista' && rol !== 'mozo' && rol !== 'admin') {
      throw new GraphQLError('No tenés permisos para consultar la cola.', {
        extensions: { code: 'FORBIDDEN' },
      });
    }

    if (
      mesaId !== null &&
      mesaId !== undefined &&
      (
        !Number.isInteger(mesaId) ||
        mesaId <= 0 ||
        mesaId > 2147483647
      )
    ) {
      throw new GraphQLError('El identificador de mesa no es válido.', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }

    if (!Number.isInteger(limit) || limit < 1) {
      throw new GraphQLError('El límite no es válido.', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }

    const rows = await listarFilasConRelaciones(mesaId, mapearEstadoFiltro(estado), limit);
    return mapearPedidos(rows);
  },

    colaBarra: async (_parent, { limit }, contexto) => {
    if (!contexto.sesion) {
      throw new GraphQLError('Necesitás iniciar sesión.', {
        extensions: { code: 'UNAUTHENTICATED' },
      });
    }

    const rol = contexto.sesion.usuario.rol;
    if (rol !== 'barista' && rol !== 'admin') {
      throw new GraphQLError('No tenés permisos para consultar la cola.', {
        extensions: { code: 'FORBIDDEN' },
      });
    }

    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new GraphQLError('El límite no es válido.', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }

    const rows = await listarFilasCola(limit);

    return mapearPedidos(rows);
  },

  resenas: async (_parent, args) => {
    const comentarios = await listarComentarios();

    return comentarios.slice(0, args.limit).map((comentario) => ({
      id: String(comentario.id),
      autor: comentario.autor ?? '',
      texto: comentario.texto ?? '',
      puntaje: comentario.calificacion ?? 0,
      creadaEn: comentario.creado_en.toISOString(),
    }));
  },

    reportePorOrigen: async (_parent, args, contexto) => {
    requerirAdminReportes(contexto);

    if (!fechaReporteSchema.safeParse(args.desde).success ||
        !fechaReporteSchema.safeParse(args.hasta).success) {
      throw new GraphQLError('Las fechas del reporte no son válidas.', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }

    if (args.desde && args.hasta && args.desde > args.hasta) {
      throw new GraphQLError(
        'La fecha inicial no puede ser posterior a la fecha final.',
        { extensions: { code: 'BAD_USER_INPUT' } },
      );
    }

    return obtenerReportePorOrigen(
      args.desde ?? null,
      args.hasta ?? null,
      args.limit ?? 20,
    );
  },


  usuarios: async (_parent, args, contexto) => {
  const usuario = contexto.sesion?.usuario;

  if (!usuario) {
    throw new GraphQLError('Debés iniciar sesión para consultar los usuarios', {
      extensions: { code: 'UNAUTHENTICATED' },
    });
  }

  if (usuario.rol !== 'admin') {
    throw new GraphQLError('No tenés permisos para consultar los usuarios', {
      extensions: { code: 'FORBIDDEN' },
    });
  }

  const limite = args.limit ?? 20;
const usuarios = await listarUsuarios(limite);

  return usuarios.slice(0, limite).map((usuario) => ({
    id: String(usuario.id),
    usuario: usuario.username,
    rol: usuario.rol.toUpperCase() as RolGraphql,
  }));
},

  yo: (_parent, _args, contexto) => {
    const usuario = contexto.sesion?.usuario;

    if (!usuario) return null;

    return {
      id: String(usuario.id),
      usuario: usuario.username,
      rol: usuario.rol.toUpperCase() as RolGraphql,
    };
  },

  diagnosticoAdmin: (_parent, _args, contexto) => {
    const usuario = contexto.sesion?.usuario;
    if (!usuario) {
      throw new GraphQLError('Debés iniciar sesión para consultar el diagnóstico', {
        extensions: { code: 'UNAUTHENTICATED' },
      });
    }
    if (usuario.rol !== 'admin') {
      throw new GraphQLError('No tenés permisos para consultar el diagnóstico', {
        extensions: { code: 'FORBIDDEN' },
      });
    }
    return obtenerDiagnostico();
  },

  productosAdmin: async (_parent, { despuesId, limit }, contexto) => {
    requerirAdminProductos(contexto);

    const cursor = despuesId != null ? parsearIdProductoAdmin(despuesId) : 0;
    const limite = limit ?? 20;
    if (!Number.isInteger(limite) || limite < 1 || limite > 100) {
      throw new GraphQLError('El límite no es válido.', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }

    const productos = await listarAdminPaginado(cursor, limite);
    return productos.map(mapearProductoAdministrable);
  },

  resumenVentasAdmin: async (_parent, _args, contexto) => {
    requerirAdminReportes(contexto);

    const [totales, promedio, producto, cantidades] = await Promise.all([
      facturacion(), ticketPromedio(), masVendido(), cantidadVendidaPorTipoExacta(),
    ]);
    return {
      facturado: totales.facturado,
      pedidos: totales.pedidos,
      ticketPromedio: promedio.promedio,
      masVendido: producto && {
        id: String(producto.id),
        nombre: producto.nombre,
        tipo: mapearTipoProducto(producto.tipo),
        unidades: producto.unidades,
      },
      cantidadPorTipo: cantidades.map((fila) => ({
        tipo: mapearTipoProducto(fila.tipo),
        unidades: fila.unidades,
      })),
    };
  },

  ventasVariedadAdmin: async (_parent, { variedad, despuesProductoId, limit }, contexto) => {
    requerirAdminReportes(contexto);

    let cursor = 0;
    if (despuesProductoId != null) {
      cursor = Number(despuesProductoId);
      if (!/^[1-9]\d*$/.test(despuesProductoId) || !Number.isSafeInteger(cursor) || cursor > 2147483647) {
        throw new GraphQLError('El identificador del producto no es válido.', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }
    }
    const limite = limit ?? 20;
    if (!Number.isInteger(limite) || limite < 1 || limite > 100) {
      throw new GraphQLError('El límite no es válido.', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }

    const ventas = await ventasPorVariedadPaginadas(variedad, cursor, limite);
    return ventas.map((venta) => ({
      productoId: String(venta.producto_id),
      variedad: venta.variedad,
      nombre: venta.nombre,
      unidades: venta.unidades,
      total: venta.total,
    }));
  },
} satisfies QueryResolvers<ContextoGraphql>;
