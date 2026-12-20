import { GraphQLError } from 'graphql';
import { crear as crearComentario } from '../../services/comentarios.service';
import {
  loginPermitido,
  registrarFalloLogin,
} from '../../services/login-rate-limit.service';

import type { ContextoGraphql } from '../contexto';
import type {
  MutationResolvers,
  Rol as RolGraphql,
} from '../generated/resolvers-types';
import { crearSesion, destruirSesion } from '../../middleware/sesion';
import { operacionPendiente } from './pendiente';
import {
  autenticar,
  cambiarRol as actualizarRol,
} from '../../services/usuarios.service';
import {
  hostPermitido,
  probarConexion as ejecutarPruebaConexion,
} from '../../services/conexion.service';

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
  crearPedido: operacionPendiente,
  cambiarEstadoPedido: operacionPendiente,
 crearResena: async (_parent, args, contexto) => {
  const usuario = contexto.sesion?.usuario;

  if (!usuario) {
    throw new GraphQLError('Debés iniciar sesión para crear una reseña', {
      extensions: { code: 'UNAUTHENTICATED' },
    });
  }

  if (
    args.texto.trim().length === 0 ||
    args.texto.length > 500
  ) {
    throw new GraphQLError('El texto debe tener entre 1 y 500 caracteres', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }

  if (
    !Number.isInteger(args.puntaje) ||
    args.puntaje < 1 ||
    args.puntaje > 5
  ) {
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

  const usuarioId = Number(args.usuarioId);

  if (!Number.isInteger(usuarioId) || usuarioId <= 0) {
    throw new GraphQLError('El ID del usuario no es válido', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }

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

  if (!hostPermitido(args.host)) {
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