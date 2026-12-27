import { GraphQLError } from 'graphql';
import { z } from 'zod';

import { calcularPrecioGraphql, MAX_INT_GRAPHQL } from '../../catalogo';
import type { DatosProductoEntrada } from '../../services/catalogo.service';
import type { Numerico, Producto as ProductoDb, TipoProducto as TipoProductoDb } from '../../tipos';
import type { ContextoGraphql } from '../contexto';
import type {
  DatosProductoAdminInput,
  ProductoAdministrable,
} from '../generated/resolvers-types';
import { TipoProducto } from '../generated/resolvers-types';
import { mapearTipoProducto } from '../mapeadores/pedidos';

const decimalNoNegativoSchema = z.string().regex(/^\d{1,8}(?:\.\d{1,2})?$/);
const variedadPermitidaSchema = z.enum(['Brasil', 'Colombia', 'Etiopía']);

const datosProductoAdminSchema = z.object({
  nombre: z.string().refine((valor) => valor.trim().length > 0 && valor.length <= 120),
  tipo: z.nativeEnum(TipoProducto),
  variedad: variedadPermitidaSchema.nullable().optional(),
  tamanio: z.string().refine((valor) => valor.length <= 40).nullable().optional(),
  gramosCafe: z.number().int().min(0).max(MAX_INT_GRAPHQL).nullable().optional(),
  precioBase: decimalNoNegativoSchema,
  precioPorGramo: decimalNoNegativoSchema,
  descripcion: z.string().refine((valor) => valor.length <= 2000),
});

const tipoGraphqlADb: Record<TipoProducto, TipoProductoDb> = {
  [TipoProducto.Expreso]: 'espresso',
  [TipoProducto.Filtrado]: 'filtrado',
  [TipoProducto.Pasteleria]: 'pasteleria',
};

export function requerirAdminProductos(contexto: ContextoGraphql): void {
  const usuario = contexto.sesion?.usuario;
  if (!usuario) {
    throw new GraphQLError('Debés iniciar sesión para administrar productos.', {
      extensions: { code: 'UNAUTHENTICATED' },
    });
  }
  if (usuario.rol !== 'admin') {
    throw new GraphQLError('No tenés permisos para administrar productos.', {
      extensions: { code: 'FORBIDDEN' },
    });
  }
}

export function parsearIdProductoAdmin(id: string): number {
  const numero = Number(id);
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(numero) || numero > MAX_INT_GRAPHQL) {
    throw new GraphQLError('El identificador del producto no es válido.', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
  return numero;
}

export function validarDatosProductoAdmin(input: DatosProductoAdminInput): DatosProductoEntrada {
  const resultado = datosProductoAdminSchema.safeParse(input);
  if (!resultado.success) {
    throw new GraphQLError('Los datos del producto no son válidos.', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }

  const datos = resultado.data;
  const gramos = datos.gramosCafe ?? null;
  const precioFinal = calcularPrecioGraphql({
    gramos,
    precio_base: datos.precioBase,
    precio_por_gramo: datos.precioPorGramo,
  });

  if (precioFinal === null) {
    throw new GraphQLError('El precio final del producto debe ser un entero entre 0 y 2147483647.', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }

  return {
    nombre: datos.nombre,
    tipo: tipoGraphqlADb[datos.tipo],
    variedad: datos.variedad ?? null,
    tamano: datos.tamanio ?? null,
    gramos,
    precio_base: datos.precioBase,
    precio_por_gramo: datos.precioPorGramo,
    descripcion: datos.descripcion,
  };
}

function formatearDecimal(valor: Numerico): string {
  if (typeof valor === 'string') return valor;
  return valor.toFixed(2);
}

export function mapearProductoAdministrable(producto: ProductoDb): ProductoAdministrable {
  const precio = calcularPrecioGraphql({
    gramos: producto.gramos,
    precio_base: producto.precio_base,
    precio_por_gramo: producto.precio_por_gramo,
  });

  if (precio === null) {
    throw new GraphQLError('Datos internos inconsistentes.', {
      extensions: { code: 'INTERNAL_SERVER_ERROR' },
    });
  }

  return {
    id: String(producto.id),
    nombre: producto.nombre,
    tipo: mapearTipoProducto(producto.tipo),
    variedad: producto.variedad ?? null,
    tamanio: producto.tamano ?? null,
    gramosCafe: producto.gramos ?? null,
    precioBase: formatearDecimal(producto.precio_base),
    precioPorGramo: formatearDecimal(producto.precio_por_gramo),
    descripcion: producto.descripcion ?? '',
    precio,
  };
}

export function esErrorUnicidadPg(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === '23505'
  );
}
