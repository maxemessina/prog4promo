// src/graphql/endpoint.ts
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
import { formatearError, limitarAlias, limitarProfundidad } from './seguridad';
import { pedidoResolvers } from './resolvers/pedido';

const typeDefs = readFileSync(path.join(__dirname, 'schema.graphql'), 'utf8');

const resolvers = {
  Query: queryResolvers,
  Mutation: mutationResolvers,
  Pedido: pedidoResolvers.Pedido,
  ItemPedido: pedidoResolvers.ItemPedido,
  Mesa: pedidoResolvers.Mesa,
} satisfies Resolvers<ContextoGraphql>;

const server = new ApolloServer<ContextoGraphql>({
  typeDefs,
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