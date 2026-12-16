import { ApolloServerErrorCode } from '@apollo/server/errors';
import type { GraphQLFormattedError } from 'graphql';

const codigosPublicos = new Set<string>([
  ...Object.values(ApolloServerErrorCode).filter((codigo) => codigo !== ApolloServerErrorCode.INTERNAL_SERVER_ERROR),
  'NOT_FOUND',
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'TOO_MANY_REQUESTS',
]);

export function formatearError(error: GraphQLFormattedError): GraphQLFormattedError {
  const codigo = error.extensions?.code;
  if (
    codigo === ApolloServerErrorCode.GRAPHQL_PARSE_FAILED ||
    codigo === ApolloServerErrorCode.GRAPHQL_VALIDATION_FAILED ||
    (codigo === ApolloServerErrorCode.BAD_USER_INPUT && !error.path)
  ) {
    return {
      message: 'La consulta o sus datos son invalidos',
      locations: error.locations,
      extensions: { code: ApolloServerErrorCode.BAD_USER_INPUT },
    };
  }

  if (typeof codigo === 'string' && codigosPublicos.has(codigo)) {
    return error;
  }

  console.error('[graphql] Error interno al procesar una solicitud');
  return {
    message: 'Error interno del servidor',
    locations: error.locations,
    path: error.path,
    extensions: { code: ApolloServerErrorCode.INTERNAL_SERVER_ERROR },
  };
}
