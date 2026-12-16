import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ApolloServer } from '@apollo/server';
import { expressMiddleware } from '@apollo/server/express4';
import type { RequestHandler } from 'express';
import { GraphQLError } from 'graphql';

import { crearContexto, type ContextoGraphql } from './contexto';
import type { Resolvers } from './generated/resolvers-types';
import { formatearError } from './seguridad';

const typeDefs = readFileSync(path.join(__dirname, 'schema.graphql'), 'utf8');

function operacionPendiente(): never {
  throw new GraphQLError('Operacion no disponible durante la migracion', {
    extensions: { code: 'INTERNAL_SERVER_ERROR' },
  });
}

const resolvers = {
  Query: {
    productos: operacionPendiente,
    producto: operacionPendiente,
    pedido: operacionPendiente,
    pedidos: operacionPendiente,
    resenas: operacionPendiente,
    reportePorOrigen: operacionPendiente,
    usuarios: operacionPendiente,
    yo: operacionPendiente,
  },
  Mutation: {
    login: operacionPendiente,
    logout: operacionPendiente,
    crearPedido: operacionPendiente,
    cambiarEstadoPedido: operacionPendiente,
    crearResena: operacionPendiente,
    cambiarRol: operacionPendiente,
    probarConexion: operacionPendiente,
  },
} satisfies Resolvers<ContextoGraphql>;

const server = new ApolloServer<ContextoGraphql>({
  typeDefs,
  includeStacktraceInErrorResponses: false,
  formatError: formatearError,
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
  void iniciarGraphql()
    .then((middleware) => middleware(req, res, next))
    .catch(next);
};
