import type { ExpressContextFunctionArgument } from '@apollo/server/express4';

import { obtenerSesion, validarCsrf } from '../middleware/sesion';
import type { Sesion } from '../tipos';

export interface ContextoGraphql {
  sesion: Sesion | null;
  validarCsrf: () => string | undefined;
}

export async function crearContexto({ req }: ExpressContextFunctionArgument): Promise<ContextoGraphql> {
  return { sesion: obtenerSesion(req), validarCsrf: () => validarCsrf(req) };
}
