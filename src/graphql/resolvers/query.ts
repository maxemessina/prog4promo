import type { ContextoGraphql } from '../contexto';
import type { QueryResolvers } from '../generated/resolvers-types';
import { operacionPendiente } from './pendiente';
import type { Rol as RolGraphql } from '../generated/resolvers-types';
import { listar as listarComentarios } from '../../services/comentarios.service';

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

  reportePorOrigen: operacionPendiente,
  usuarios: operacionPendiente,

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