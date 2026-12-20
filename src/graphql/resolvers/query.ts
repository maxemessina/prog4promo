import type { ContextoGraphql } from '../contexto';
import type { QueryResolvers } from '../generated/resolvers-types';
import { operacionPendiente } from './pendiente';
import type { Rol as RolGraphql } from '../generated/resolvers-types';
import { listar as listarComentarios } from '../../services/comentarios.service';
import { GraphQLError } from 'graphql';
import { listar as listarUsuarios } from '../../services/usuarios.service';
import {
  reportePorOrigen as obtenerReportePorOrigen,
} from '../../services/reportes.service';

export const queryResolvers = {
  productos: operacionPendiente,
  producto: operacionPendiente,
  pedido: operacionPendiente,
  pedidos: operacionPendiente,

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