import { ApolloServerErrorCode } from '@apollo/server/errors';
import {
  GraphQLError,
  Kind,
  type GraphQLFormattedError,
  type SelectionSetNode,
  type ValidationRule,
} from 'graphql';
import { GraphQLError as GraphQLErrorCjs } from 'graphql/error/GraphQLError.js';

const codigosPublicos = new Set<string>([
  ...Object.values(ApolloServerErrorCode).filter((codigo) => codigo !== ApolloServerErrorCode.INTERNAL_SERVER_ERROR),
  'NOT_FOUND',
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'TOO_MANY_REQUESTS',
]);

const maximoAlias = 10;

export const limitarAlias: ValidationRule = (contexto) => ({
  OperationDefinition(operacion) {
    const fragmentosContados = new Map<string, number>();
    const fragmentosActivos = new Set<string>();

    function contar(seleccion: SelectionSetNode): number {
      let total = 0;
      for (const campo of seleccion.selections) {
        if (campo.kind === Kind.FIELD) {
          total += campo.alias ? 1 : 0;
          if (campo.selectionSet) total += contar(campo.selectionSet);
        } else if (campo.kind === Kind.INLINE_FRAGMENT) {
          total += contar(campo.selectionSet);
        } else {
          const nombre = campo.name.value;
          let cantidad = fragmentosContados.get(nombre);
          if (cantidad === undefined && !fragmentosActivos.has(nombre)) {
            const fragmento = contexto.getFragment(nombre);
            if (fragmento) {
              fragmentosActivos.add(nombre);
              cantidad = contar(fragmento.selectionSet);
              fragmentosActivos.delete(nombre);
              fragmentosContados.set(nombre, cantidad);
            }
          }
          total += cantidad ?? 0;
        }
        if (total > maximoAlias) return total;
      }
      return total;
    }

    if (contar(operacion.selectionSet) > maximoAlias) {
      contexto.reportError(new GraphQLError('La operacion supera el limite de alias', {
        nodes: operacion,
        extensions: { code: 'BAD_USER_INPUT' },
      }));
    }
  },
});

export const limitarProfundidad: ValidationRule = (contexto) => ({
  OperationDefinition(operacion) {
    const pendientes = [{ seleccion: operacion.selectionSet, profundidad: 0 }];
    const fragmentosVisitados = new Map<string, number>();

    while (pendientes.length > 0) {
      const actual = pendientes.pop();
      if (!actual) break;

      for (const seleccion of actual.seleccion.selections) {
        if (seleccion.kind === Kind.FIELD) {
          const profundidad = actual.profundidad + 1;
          if (profundidad > 6) {
            contexto.reportError(new GraphQLError('La operacion supera la profundidad maxima', {
              nodes: seleccion,
              extensions: { code: 'BAD_USER_INPUT' },
            }));
            return;
          }
          if (seleccion.selectionSet) {
            pendientes.push({ seleccion: seleccion.selectionSet, profundidad });
          }
        } else if (seleccion.kind === Kind.INLINE_FRAGMENT) {
          pendientes.push({ seleccion: seleccion.selectionSet, profundidad: actual.profundidad });
        } else {
          const nombre = seleccion.name.value;
          const visitado = fragmentosVisitados.get(nombre);
          if (visitado !== undefined && visitado >= actual.profundidad) continue;

          const fragmento = contexto.getFragment(nombre);
          if (fragmento) {
            fragmentosVisitados.set(nombre, actual.profundidad);
            pendientes.push({ seleccion: fragmento.selectionSet, profundidad: actual.profundidad });
          }
        }
      }
    }
  },
});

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
