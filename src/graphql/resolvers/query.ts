import { GraphQLError } from 'graphql';

import { calcularPrecio, NOTAS_ORIGEN } from '../../catalogo';
import { pool } from '../../db';
import { listar as listarComentarios } from '../../services/comentarios.service';
import { listar as listarUsuarios } from '../../services/usuarios.service';
import {
  reportePorOrigen as obtenerReportePorOrigen,
} from '../../services/reportes.service';
import type { Numerico, Variedad } from '../../tipos';
import type { ContextoGraphql } from '../contexto';
import type {
  Pedido,
  Producto,
  QueryResolvers,
  Rol as RolGraphql,
} from '../generated/resolvers-types';
import { EstadoPedido, TipoProducto } from '../generated/resolvers-types';
import { listar as listarProductos, obtener as obtenerProducto } from '../../services/catalogo.service';


interface PedidoRow {
  id: number;
  mesa_id: number | null;
  mesa_numero: number | null;
  estado: string;
  total: Numerico;
  creado_en: Date;
  item_id: number | null;
  producto_id: number | null;
  cantidad: number | null;
  precio_unitario: Numerico | null;
  producto_nombre: string | null;
  producto_tipo: string | null;
  producto_variedad: string | null;
  producto_tamano: string | null;
  producto_gramos: number | null;
  producto_precio_base: Numerico | null;
  producto_precio_por_gramo: Numerico | null;
}

function mapEstadoPersistido(estado: string): EstadoPedido {
  switch (estado) {
    case 'abierto':
      return EstadoPedido.Pendiente;
    case 'preparando':
      return EstadoPedido.EnPreparacion;
    case 'listo':
      return EstadoPedido.Listo;
    case 'entregado':
      return EstadoPedido.Entregado;
    case 'cancelado':
      return EstadoPedido.Cancelado;
    default:
      throw new GraphQLError('Datos internos inconsistentes.', {
        extensions: { code: 'INTERNAL_SERVER_ERROR' },
      });
  }
}

function mapEstadoFiltro(
  estado: EstadoPedido | null | undefined,
): string | null {
  switch (estado) {
    case undefined:
    case null:
      return null;
    case EstadoPedido.Pendiente:
      return 'abierto';
    case EstadoPedido.EnPreparacion:
      return 'preparando';
    case EstadoPedido.Listo:
      return 'listo';
    case EstadoPedido.Entregado:
      return 'entregado';
    case EstadoPedido.Cancelado:
      return 'cancelado';
  }
}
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
function mapPedidoRow(row: PedidoRow): Pedido {
  let mesa = null;
  if (row.mesa_id !== null && row.mesa_numero !== null) {
    mesa = {
      id: String(row.mesa_id),
      numero: row.mesa_numero,
      pedidos: [],
    };
  }

  return {
    id: String(row.id),
    mesa,
    estado: mapEstadoPersistido(row.estado),
    items: [],
    total: Number(row.total),
    creadoEn: row.creado_en instanceof Date
      ? row.creado_en.toISOString()
      : String(row.creado_en),
  };
}

function agregarItemPedido(pedido: Pedido, row: PedidoRow): void {
  if (row.item_id === null || row.producto_id === null) return;

  let tipoProducto: TipoProducto;
  switch (row.producto_tipo) {
    case 'espresso':
      tipoProducto = TipoProducto.Expreso;
      break;
    case 'filtrado':
      tipoProducto = TipoProducto.Filtrado;
      break;
    case 'pasteleria':
      tipoProducto = TipoProducto.Pasteleria;
      break;
    default:
      throw new GraphQLError('Datos internos inconsistentes.', {
        extensions: { code: 'INTERNAL_SERVER_ERROR' },
      });
  }

  let variedad: Producto['variedad'];
  if (row.producto_variedad === null) {
    variedad = null;
  } else {
    switch (row.producto_variedad) {
      case 'Brasil':
      case 'Colombia':
      case 'Etiopía':
        variedad = {
          nombre: row.producto_variedad,
          descripcion: NOTAS_ORIGEN[row.producto_variedad as Variedad],
        };
        break;
      default:
        throw new GraphQLError('Datos internos inconsistentes.', {
          extensions: { code: 'INTERNAL_SERVER_ERROR' },
        });
    }
  }

  const cantidad = row.cantidad ?? 0;
  const precioUnitario = Number(row.precio_unitario);

  pedido.items.push({
    cantidad,
    subtotal: precioUnitario * cantidad,
    producto: {
      id: String(row.producto_id),
      tipo: tipoProducto,
      nombre: row.producto_nombre ?? '',
      tamanio: row.producto_tamano,
      gramosCafe: row.producto_gramos,
      variedad,
      precio: calcularPrecio({
        gramos: row.producto_gramos,
        precio_por_gramo: row.producto_precio_por_gramo ?? 0,
        precio_base: row.producto_precio_base ?? 0,
      }),
    } satisfies Producto,
  });
}

const tipoProductoGraphql = {
  espresso: TipoProducto.Expreso,
  filtrado: TipoProducto.Filtrado,
  pasteleria: TipoProducto.Pasteleria,
} as const;

export const queryResolvers = {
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
    });

    return productos
      .filter(
        (producto) =>
          filtro?.precioMax == null || producto.precio <= filtro.precioMax,
      )
      .slice(0, limite)
      .map(mapProductoGraphql);
  },

  producto: async (_parent, { id }) => {
    const idNumerico = Number(id);

    if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(idNumerico)) {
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

    const { rows } = await pool.query<PedidoRow>(
      `SELECT
         p.id,
         p.mesa_id,
         m.numero AS mesa_numero,
         p.estado,
         p.total,
         p.creado_en,
         pi.id AS item_id,
         pi.producto_id,
         pi.cantidad,
         pi.precio_unitario,
         pr.nombre AS producto_nombre,
         pr.tipo AS producto_tipo,
         pr.variedad AS producto_variedad,
         pr.tamano AS producto_tamano,
         pr.gramos AS producto_gramos,
         pr.precio_base AS producto_precio_base,
         pr.precio_por_gramo AS producto_precio_por_gramo
       FROM pedidos p
       LEFT JOIN mesas m ON m.id = p.mesa_id
       LEFT JOIN pedido_items pi ON pi.pedido_id = p.id
       LEFT JOIN productos pr ON pr.id = pi.producto_id
       WHERE p.id = $1
       ORDER BY pi.id`,
      [pedidoId],
    );

    if (rows.length === 0) {
      throw new GraphQLError('Pedido no encontrado.', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    const pedido = mapPedidoRow(rows[0]);
    for (const row of rows) {
      agregarItemPedido(pedido, row);
    }
    return pedido;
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

    const condiciones = ['1 = 1'];
    const valores: unknown[] = [];

    if (mesaId !== null && mesaId !== undefined) {
      valores.push(mesaId);
      condiciones.push(`p.mesa_id = $${valores.length}`);
    }

    const estadoPersistido = mapEstadoFiltro(estado);
    if (estadoPersistido) {
      valores.push(estadoPersistido);
      condiciones.push(`p.estado = $${valores.length}`);
    }

    valores.push(limit);
    const { rows } = await pool.query<PedidoRow>(
      `WITH pedidos_seleccionados AS (
         SELECT p.*, m.numero AS mesa_numero
         FROM pedidos p
         LEFT JOIN mesas m ON m.id = p.mesa_id
         WHERE ${condiciones.join(' AND ')}
         ORDER BY p.id DESC
         LIMIT $${valores.length}
       )
       SELECT
         ps.id,
         ps.mesa_id,
         ps.mesa_numero,
         ps.estado,
         ps.total,
         ps.creado_en,
         pi.id AS item_id,
         pi.producto_id,
         pi.cantidad,
         pi.precio_unitario,
         pr.nombre AS producto_nombre,
         pr.tipo AS producto_tipo,
         pr.variedad AS producto_variedad,
         pr.tamano AS producto_tamano,
         pr.gramos AS producto_gramos,
         pr.precio_base AS producto_precio_base,
         pr.precio_por_gramo AS producto_precio_por_gramo
       FROM pedidos_seleccionados ps
       LEFT JOIN pedido_items pi ON pi.pedido_id = ps.id
       LEFT JOIN productos pr ON pr.id = pi.producto_id
       ORDER BY ps.id DESC, pi.id`,
      valores,
    );

    const pedidos = new Map<number, Pedido>();
    for (const row of rows) {
      let pedido = pedidos.get(row.id);
      if (!pedido) {
        pedido = mapPedidoRow(row);
        pedidos.set(row.id, pedido);
      }
      agregarItemPedido(pedido, row);
    }

    return [...pedidos.values()];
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

    const { rows } = await pool.query<PedidoRow>(
      `WITH pedidos_seleccionados AS (
         SELECT p.*, m.numero AS mesa_numero
         FROM pedidos p
         LEFT JOIN mesas m ON m.id = p.mesa_id
         WHERE p.estado IN ('abierto', 'preparando')
         ORDER BY p.id DESC
         LIMIT $1
       )
       SELECT
         ps.id,
         ps.mesa_id,
         ps.mesa_numero,
         ps.estado,
         ps.total,
         ps.creado_en,
         pi.id AS item_id,
         pi.producto_id,
         pi.cantidad,
         pi.precio_unitario,
         pr.nombre AS producto_nombre,
         pr.tipo AS producto_tipo,
         pr.variedad AS producto_variedad,
         pr.tamano AS producto_tamano,
         pr.gramos AS producto_gramos,
         pr.precio_base AS producto_precio_base,
         pr.precio_por_gramo AS producto_precio_por_gramo
       FROM pedidos_seleccionados ps
       LEFT JOIN pedido_items pi ON pi.pedido_id = ps.id
       LEFT JOIN productos pr ON pr.id = pi.producto_id
       ORDER BY ps.id DESC, pi.id`,
      [limit],
    );

    const pedidos = new Map<number, Pedido>();

    for (const row of rows) {
      let pedido = pedidos.get(row.id);

      if (!pedido) {
        pedido = mapPedidoRow(row);
        pedidos.set(row.id, pedido);
      }

      agregarItemPedido(pedido, row);
    }

    return [...pedidos.values()];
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

    const fechaValida = (fecha: string | null | undefined): boolean => {
      if (fecha == null) return true;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return false;

      const [anio, mes, dia] = fecha.split('-').map(Number);
      const fechaUtc = new Date(Date.UTC(anio, mes - 1, dia));

      return (
        fechaUtc.getUTCFullYear() === anio &&
        fechaUtc.getUTCMonth() === mes - 1 &&
        fechaUtc.getUTCDate() === dia
      );
    };

    if (!fechaValida(args.desde) || !fechaValida(args.hasta)) {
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
} satisfies QueryResolvers<ContextoGraphql>;
