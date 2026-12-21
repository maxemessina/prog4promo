import type { ExpressContextFunctionArgument } from '@apollo/server/express4';
import type { Request, Response } from 'express';

import { obtenerSesion, validarCsrf } from '../middleware/sesion';
import type { Sesion } from '../tipos';
import { crearLoaders } from './loaders';

export interface ContextoGraphql {
  req: Request;
  res: Response;
  sesion: Sesion | null;
  loaders: ReturnType<typeof crearLoaders>;
  validarCsrf: () => string | undefined;
}

export async function crearContexto({
  req,
  res,
}: ExpressContextFunctionArgument): Promise<ContextoGraphql> {
  return {
    req,
    res,
    loaders: crearLoaders(),
    sesion: obtenerSesion(req),
    validarCsrf: () => validarCsrf(req),
  };
}