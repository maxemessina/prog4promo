import { GraphQLError } from 'graphql';
import { z } from 'zod';

import { calcularPrecio, NOTAS_ORIGEN } from '../../catalogo';
import { pool } from '../../db';
import { crearSesion, destruirSesion } from '../../middleware/sesion';
import { crear as crearComentario } from '../../services/comentarios.service';
import {
  loginPermitido,
  registrarFalloLogin,
} from '../../services/login-rate-limit.service';
import { crearPedidoGraphql } from '../../services/pedidos-graphql.service';
import type { Numerico, Variedad as VariedadInterna } from '../../tipos';
import type { ContextoGraphql } from '../contexto';
import type {
  MutationResolvers,
  Pedido,
  Producto,
  Rol as RolGraphql,
  Variedad,
} from '../generated/resolvers-types';
import { EstadoPedido, TipoProducto } from '../generated/resolvers-types';
import {
  autenticar,
  cambiarRol as actualizarRol,
} from '../../services/usuarios.service';
import {
  hostPermitido,
  probarConexion as ejecutarPruebaConexion,
} from '../../services/conexion.service';

const idUsuarioSchema = z.coerce.number().int().positive().max(2147483647);
const hostConexionSchema = z.string().refine(hostPermitido);

interface PedidoEstadoRow {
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

function estadoPersistido(estado: EstadoPedido): string {
  switch (estado) {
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

function estadoGraphql(estado: string): EstadoPedido {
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

function transicionPermitida(actual: EstadoPedido, siguiente: EstadoPedido): boolean {
  switch (actual) {
    case EstadoPedido.Pendiente:
      return siguiente === EstadoPedido.EnPreparacion ||
        siguiente === EstadoPedido.Cancelado;
    case EstadoPedido.EnPreparacion:
      return siguiente === EstadoPedido.Listo;
    case EstadoPedido.Listo:
      return siguiente === EstadoPedido.Entregado;
    default:
      return false;
  }
}

const textoResenaSchema = z.string().max(500).refine((texto) => texto.trim().length > 0);
const puntajeResenaSchema = z.number().int().min(1).max(5);

export const mutationResolvers = {
  login: async (_parent, args, contexto) => {
  const ip = contexto.req.ip || 'desconocida';

  if (!loginPermitido(ip, args.usuario)) {
    throw new GraphQLError(
      'Demasiados intentos. Intentá nuevamente más tarde.',
      { extensions: { code: 'TOO_MANY_REQUESTS' } },
    );
  }

  const usuario = await autenticar(args.usuario, args.contrasena);

  if (!usuario) {
    registrarFalloLogin(ip, args.usuario);

    throw new GraphQLError('Usuario o contraseña incorrectos', {
      extensions: { code: 'UNAUTHENTICATED' },
    });
  }

  crearSesion(contexto.req, contexto.res, {
    id: usuario.id,
    username: usuario.username,
    rol: usuario.rol,
    nombre: usuario.nombre,
  });

  return {
    id: String(usuario.id),
    usuario: usuario.username,
    rol: usuario.rol.toUpperCase() as RolGraphql,
  };
},
  logout: (_parent, _args, contexto) => {
    destruirSesion(contexto.req);
    contexto.res.clearCookie('sid', { path: '/' });
    return true;
  },
  crearPedido: async (_parent, { input }, contexto) => {
    if (!contexto.sesion) {
      throw new GraphQLError('Necesitás iniciar sesión.', {
        extensions: { code: 'UNAUTHENTICATED' },
      });
    }

    const rol = contexto.sesion.usuario.rol;
    if (rol !== 'cliente' && rol !== 'mozo' && rol !== 'admin') {
      throw new GraphQLError('No tenés permisos para crear pedidos.', {
        extensions: { code: 'FORBIDDEN' },
      });
    }

    try {
      const resultado = await crearPedidoGraphql(
        {
          mesaId: input.mesaId,
          items: input.items.map((item) => ({
            productoId: item.productoId,
            cantidad: item.cantidad,
          })),
        },
        contexto.sesion.usuario.username,
      );

      const items = resultado.items.map((item): Pedido['items'][number] => ({
        cantidad: item.cantidad,
        subtotal: item.precio_unitario * item.cantidad,
        producto: {
          id: String(item.producto.id),
          tipo: (() => {
            switch (item.producto.tipo) {
              case 'espresso':
                return TipoProducto.Expreso;
              case 'filtrado':
                return TipoProducto.Filtrado;
              case 'pasteleria':
                return TipoProducto.Pasteleria;
              default:
                throw new GraphQLError('Datos internos inconsistentes.', {
                  extensions: { code: 'INTERNAL_SERVER_ERROR' },
                });
            }
          })(),
          nombre: item.producto.nombre,
          tamanio: item.producto.tamano,
          gramosCafe: item.producto.gramos,
          variedad: item.producto.variedad === null
            ? null
            : (() => {
                switch (item.producto.variedad) {
                  case 'Brasil':
                  case 'Colombia':
                  case 'Etiopía':
                    return {
                      nombre: item.producto.variedad,
                      descripcion: NOTAS_ORIGEN[item.producto.variedad],
                    } satisfies Variedad;
                  default:
                    throw new GraphQLError('Datos internos inconsistentes.', {
                      extensions: { code: 'INTERNAL_SERVER_ERROR' },
                    });
                }
              })(),
          precio: item.producto.precio,
        } satisfies Producto,
      }));

      return {
        id: String(resultado.id),
        mesa: resultado.mesa_id !== null && resultado.mesa_numero !== null
          ? {
              id: String(resultado.mesa_id),
              numero: resultado.mesa_numero,
              pedidos: [],
            }
          : null,
        estado: EstadoPedido.Pendiente,
        items,
        total: resultado.total,
        creadoEn: resultado.creado_en instanceof Date
          ? resultado.creado_en.toISOString()
          : String(resultado.creado_en),
      } satisfies Pedido;
    } catch (error) {
      if (error instanceof Error && error.name === 'ValidationError') {
        throw new GraphQLError(error.message, {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }
      throw error;
    }
  },

  cambiarEstadoPedido: async (_parent, { id, estado }, contexto) => {
    if (!contexto.sesion) {
      throw new GraphQLError('Necesitás iniciar sesión.', {
        extensions: { code: 'UNAUTHENTICATED' },
      });
    }

    const rol = contexto.sesion.usuario.rol;
    if (rol !== 'barista' && rol !== 'admin') {
      throw new GraphQLError('No tenés permisos para cambiar estados.', {
        extensions: { code: 'FORBIDDEN' },
      });
    }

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

    const conexion = await pool.connect();
    let transactionStarted = false;

    try {
      await conexion.query('BEGIN');
      transactionStarted = true;

      const pedidoResult = await conexion.query<
        Pick<PedidoEstadoRow, 'id' | 'mesa_id' | 'estado' | 'total' | 'creado_en'>
      >(
        `SELECT id, mesa_id, estado, total, creado_en
         FROM pedidos
         WHERE id = $1
         FOR UPDATE`,
        [pedidoId],
      );

      const pedidoActual = pedidoResult.rows[0];
      if (!pedidoActual) {
        throw new GraphQLError('Pedido no encontrado.', {
          extensions: { code: 'NOT_FOUND' },
        });
      }

      const estadoActual = estadoGraphql(pedidoActual.estado);
      if (!transicionPermitida(estadoActual, estado)) {
        throw new GraphQLError('La transición de estado no está permitida.', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }

      await conexion.query(
        `UPDATE pedidos
         SET estado = $1
         WHERE id = $2`,
        [estadoPersistido(estado), pedidoId],
      );

      const resultado = await conexion.query<PedidoEstadoRow>(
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

      const pedidoRow = resultado.rows[0];
      if (!pedidoRow) {
        throw new Error('No se pudo recuperar el pedido actualizado.');
      }

      const items: Pedido['items'] = [];
      for (const row of resultado.rows) {
        if (row.item_id === null || row.producto_id === null) continue;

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
                descripcion: NOTAS_ORIGEN[row.producto_variedad as VariedadInterna],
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

        items.push({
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

      const pedidoActualizado = {
        id: String(pedidoRow.id),
        mesa: pedidoRow.mesa_id !== null && pedidoRow.mesa_numero !== null
          ? {
              id: String(pedidoRow.mesa_id),
              numero: pedidoRow.mesa_numero,
              pedidos: [],
            }
          : null,
        estado,
        items,
        total: Number(pedidoRow.total),
        creadoEn: pedidoRow.creado_en instanceof Date
          ? pedidoRow.creado_en.toISOString()
          : String(pedidoRow.creado_en),
      } satisfies Pedido;

      await conexion.query('COMMIT');
      transactionStarted = false;

      return pedidoActualizado;
    } catch (error) {
      if (transactionStarted) {
        try {
          await conexion.query('ROLLBACK');
        } catch {
          // Se mantiene el error original.
        }
      }
      throw error;
    } finally {
      conexion.release();
    }
  },

  crearResena: async (_parent, args, contexto) => {
    const usuario = contexto.sesion?.usuario;

    if (!usuario) {
      throw new GraphQLError('Debés iniciar sesión para crear una reseña', {
        extensions: { code: 'UNAUTHENTICATED' },
      });
    }

    if (!textoResenaSchema.safeParse(args.texto).success) {
      throw new GraphQLError('El texto debe tener entre 1 y 500 caracteres', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }

    if (!puntajeResenaSchema.safeParse(args.puntaje).success) {
      throw new GraphQLError('El puntaje debe ser un entero entre 1 y 5', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }

    const comentario = await crearComentario({
      autor: usuario.nombre ?? usuario.username,
      texto: args.texto,
      calificacion: args.puntaje,
    });

    return {
      id: String(comentario.id),
      autor: usuario.nombre ?? usuario.username,
      texto: args.texto,
      puntaje: args.puntaje,
      creadaEn: comentario.creado_en.toISOString(),
    };
  },

  cambiarRol: async (_parent, args, contexto) => {
  const usuario = contexto.sesion?.usuario;

  if (!usuario) {
    throw new GraphQLError('Debés iniciar sesión para cambiar roles', {
      extensions: { code: 'UNAUTHENTICATED' },
    });
  }

  if (usuario.rol !== 'admin') {
    throw new GraphQLError('No tenés permisos para cambiar roles', {
      extensions: { code: 'FORBIDDEN' },
    });
  }

  const idValidado = idUsuarioSchema.safeParse(args.usuarioId);
  if (!idValidado.success) {
    throw new GraphQLError('El ID del usuario no es válido', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
  const usuarioId = idValidado.data;

  if (usuario.id === usuarioId) {
    throw new GraphQLError('No podés cambiar tu propio rol', {
      extensions: { code: 'FORBIDDEN' },
    });
  }

  const rolesPermitidos = ['ADMIN', 'BARISTA', 'MOZO', 'CLIENTE'];

  if (!rolesPermitidos.includes(args.rol)) {
    throw new GraphQLError('El rol indicado no es válido', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }

  const actualizado = await actualizarRol(
    usuarioId,
    args.rol.toLowerCase() as 'admin' | 'barista' | 'mozo' | 'cliente',
  );

  if (!actualizado) {
    throw new GraphQLError('El usuario no existe', {
      extensions: { code: 'NOT_FOUND' },
    });
  }

  return {
    id: String(actualizado.id),
    usuario: actualizado.username,
    rol: actualizado.rol.toUpperCase() as RolGraphql,
  };
},

  probarConexion: async (_parent, args, contexto) => {
  const usuario = contexto.sesion?.usuario;

  if (!usuario) {
    throw new GraphQLError('Debés iniciar sesión para probar la conexión', {
      extensions: { code: 'UNAUTHENTICATED' },
    });
  }

  if (usuario.rol !== 'admin') {
    throw new GraphQLError('No tenés permisos para probar la conexión', {
      extensions: { code: 'FORBIDDEN' },
    });
  }

  if (!hostConexionSchema.safeParse(args.host).success) {
    throw new GraphQLError('El servidor indicado no está permitido', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }

  try {
    const resultado = await ejecutarPruebaConexion(args.host);
    return resultado.error === null;
  } catch {
    return false;
  }
},
} satisfies MutationResolvers<ContextoGraphql>;
