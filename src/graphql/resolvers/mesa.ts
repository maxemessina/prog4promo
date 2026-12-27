import { GraphQLError } from 'graphql';

import type { MesaResolvers } from '../generated/resolvers-types';
import type { ContextoGraphql } from '../contexto';
import { mapearEstadoFiltro, mapearPedidos } from '../mapeadores/pedidos';

export const mesaResolvers = {
  pedidos: async (mesa, { estado, limit }, contexto) => {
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

    const mesaId = Number(mesa.id);
    if (!Number.isInteger(mesaId) || mesaId <= 0) {
      throw new GraphQLError('Datos internos inconsistentes.', {
        extensions: { code: 'INTERNAL_SERVER_ERROR' },
      });
    }

    const rows = await contexto.loaders.pedidosPorMesa.load({
      mesaId,
      estado: mapearEstadoFiltro(estado),
      limit,
    });
    return mapearPedidos(rows, { id: String(mesaId), numero: mesa.numero });
  },
} satisfies MesaResolvers<ContextoGraphql>;
