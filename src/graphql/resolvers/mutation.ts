import type { ContextoGraphql } from '../contexto';
import type { MutationResolvers } from '../generated/resolvers-types';
import { operacionPendiente } from './pendiente';

export const mutationResolvers = {
  login: operacionPendiente,
  logout: operacionPendiente,
  crearPedido: operacionPendiente,
  cambiarEstadoPedido: operacionPendiente,
  crearResena: operacionPendiente,
  cambiarRol: operacionPendiente,
  probarConexion: operacionPendiente,
} satisfies MutationResolvers<ContextoGraphql>;
