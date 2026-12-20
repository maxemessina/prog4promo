import { schema } from './schema';
import * as catalogo from '../services/catalogo.service';

interface ArgumentosProductos {
  tipo?: string;
  variedad?: string;
  q?: string;
}

interface ArgumentosProducto {
  id: string;
}

export const root = {
  productos: (args: ArgumentosProductos) => {
    return catalogo.listar(args);
  },

  producto: (args: ArgumentosProducto) => {
    return catalogo.obtener(args.id);
  },

  variedades: () => {
    return catalogo.variedades();
  },
};
