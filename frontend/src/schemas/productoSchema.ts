import { z } from 'zod';

const variedadSchema = z.object({
  nombre: z.string(),
  descripcion: z.string(),
});

const productoBaseSchema = z.object({
  id: z.coerce.number(),
  tipo: z.enum(['EXPRESO', 'FILTRADO', 'PASTELERIA']),
  nombre: z.string().min(1),
  tamanio: z.string().nullable(),
  gramosCafe: z.number().nullable(),
  variedad: variedadSchema.nullable(),
  precio: z.number().nonnegative(),
});

export const productosGraphqlRespuestaSchema = z.object({
  productos: z.array(productoBaseSchema),
});

export type Producto = z.infer<typeof productoBaseSchema>;