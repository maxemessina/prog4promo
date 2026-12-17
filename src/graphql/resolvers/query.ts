import type { ContextoGraphql } from '../contexto';
import type { QueryResolvers } from '../generated/resolvers-types';
import { operacionPendiente } from './pendiente';

export const queryResolvers = {
  productos: operacionPendiente,
  producto: operacionPendiente,
  pedido: operacionPendiente,
  pedidos: operacionPendiente,
  resenas: operacionPendiente,
  reportePorOrigen: operacionPendiente,
  usuarios: operacionPendiente,
  yo: operacionPendiente,
} satisfies QueryResolvers<ContextoGraphql>;
