import { GraphQLError } from 'graphql';

export function operacionPendiente(): never {
  throw new GraphQLError('Operacion no disponible durante la migracion', {
    extensions: { code: 'INTERNAL_SERVER_ERROR' },
  });
}
