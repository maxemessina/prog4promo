import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ApolloServer } from '@apollo/server';
import { expressMiddleware } from '@apollo/server/express4';
import type { RequestHandler } from 'express';
import { GraphQLError } from 'graphql/error/GraphQLError.js';

import { limitarComplejidad } from './complejidad';
import { crearContexto, type ContextoGraphql } from './contexto';
import type { Resolvers } from './generated/resolvers-types';
import { mutationResolvers } from './resolvers/mutation';
import { queryResolvers } from './resolvers/query';
import { mesaResolvers } from './resolvers/mesa';
import { formatearError, limitarAlias, limitarProfundidad } from './seguridad';
import {
  resetearDatosE2E,
  sembrarDatosE2E,
} from '../e2e/fixtures';


const typeDefs = readFileSync(path.join(__dirname, 'schema.graphql'), 'utf8');

const typeDefsE2E = `
  ${typeDefs}
  extend type Mutation {
    resetearE2E: Boolean!
    sembrarE2E: Boolean!
  }
`;

const schemaActivo = process.env.NODE_ENV === 'test' ? typeDefsE2E : typeDefs;

const resolvers = {
  Query: queryResolvers,
  Mutation: {
    ...mutationResolvers,
    ...(process.env.NODE_ENV === 'test'
  ? {
      resetearE2E: async (_parent: unknown, _args: unknown, contexto: ContextoGraphql) => {
        if (contexto.sesion?.usuario.rol !== 'admin') {
          throw new GraphQLError('No autorizado.', {
            extensions: { code: 'FORBIDDEN' },
          });
        }
        await resetearDatosE2E();
        return true;
      },
      sembrarE2E: async (_parent: unknown, _args: unknown, contexto: ContextoGraphql) => {
        if (contexto.sesion?.usuario.rol !== 'admin') {
          throw new GraphQLError('No autorizado.', {
            extensions: { code: 'FORBIDDEN' },
          });
        }
        await sembrarDatosE2E();
        return true;
      },
    }
  : {}),
  },
  Mesa: mesaResolvers,
} satisfies Resolvers<ContextoGraphql>;

export const server = new ApolloServer<ContextoGraphql>({
  typeDefs: schemaActivo,
  allowBatchedHttpRequests: false,
  includeStacktraceInErrorResponses: false,
  formatError: formatearError,
  validationRules: [limitarAlias, limitarProfundidad],
  plugins: [{
    async requestDidStart() {
      return {
        async didResolveOperation({ operation, contextValue }) {
          if (!operation) throw new Error('No existe una operacion GraphQL seleccionada');
          if (operation.operation !== 'mutation') return;
          const error = contextValue.validarCsrf();
          if (error) {
            throw new GraphQLError(error, {
              extensions: { code: 'FORBIDDEN', http: { status: 403 } },
            });
          }
        },
      };
    },
  }, limitarComplejidad],
  resolvers,
});

let middlewarePromise: Promise<RequestHandler> | undefined;

export function iniciarGraphql(): Promise<RequestHandler> {
  if (!middlewarePromise) {
    middlewarePromise = server.start().then(() => expressMiddleware(server, { context: crearContexto }));
  }
  return middlewarePromise;
}

export const endpointGraphql: RequestHandler = (req, res, next) => {
  if (Array.isArray(req.body)) {
    res.status(400).json({
      errors: [{
        message: 'No se permiten lotes de operaciones',
        extensions: { code: 'BAD_USER_INPUT' },
      }],
    });
    return;
  }

  void iniciarGraphql()
    .then((middleware) => middleware(req, res, next))
    .catch(next);
};