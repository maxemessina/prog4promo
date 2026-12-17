import { ApolloServerErrorCode } from '@apollo/server/errors';
import { GraphQLError, type GraphQLFormattedError } from 'graphql';
import { GraphQLError as GraphQLErrorCjs } from 'graphql/error/GraphQLError.js';

const codigosPublicos = new Set<string>([
  ...Object.values(ApolloServerErrorCode).filter((codigo) => codigo !== ApolloServerErrorCode.INTERNAL_SERVER_ERROR),
  'NOT_FOUND',
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'TOO_MANY_REQUESTS',
]);

// Apollo usa GraphQL CJS; Vitest tambien puede cargar su version ESM.
function esErrorGraphql(error: unknown): error is GraphQLError {
  return error instanceof GraphQLError || error instanceof GraphQLErrorCjs;
}

export function formatearError(error: GraphQLFormattedError, original: unknown): GraphQLFormattedError {
  const codigo = error.extensions?.code;
  while (esErrorGraphql(original) && original.originalError) {
    original = original.originalError;
  }

  if (
    esErrorGraphql(original) &&
    (
      codigo === ApolloServerErrorCode.GRAPHQL_PARSE_FAILED ||
      codigo === ApolloServerErrorCode.GRAPHQL_VALIDATION_FAILED ||
      (codigo === ApolloServerErrorCode.BAD_USER_INPUT && !error.path)
    )
  ) {
    return {
      message: 'La consulta o sus datos son invalidos',
      locations: error.locations,
      extensions: { code: ApolloServerErrorCode.BAD_USER_INPUT },
    };
  }

  if (esErrorGraphql(original) && typeof codigo === 'string' && codigosPublicos.has(codigo)) {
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
