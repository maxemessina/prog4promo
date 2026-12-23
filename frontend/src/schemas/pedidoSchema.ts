
import { z } from 'zod';

const estadoPedidoSchema = z.enum([
    'PENDIENTE',
    'EN_PREPARACION',
    'LISTO',
    'ENTREGADO',
    'CANCELADO',
]);

const productoPedidoSchema = z.object({
    id: z.string(),
    nombre: z.string().min(1),
    precio: z.number().nonnegative(),
});

const itemPedidoSchema = z.object({
    producto: productoPedidoSchema,
    cantidad: z.number().int().positive(),
    subtotal: z.number().nonnegative(),
});

const pedidoSchema = z.object({
    id: z.string(),
    estado: estadoPedidoSchema,
    total: z.number().nonnegative(),
    creadoEn: z.string().min(1),
    items: z.array(itemPedidoSchema),
});

export const crearPedidoGraphqlRespuestaSchema = z.object({
    crearPedido: pedidoSchema,
});

export const obtenerPedidoGraphqlRespuestaSchema = z.object({
    pedido: pedidoSchema.nullable(),
});

const itemNuevoPedidoSchema = z.object({
    productoId: z.union([
        z.string().min(1),
        z.number().int().positive(),
    ]),
    cantidad: z.number().int().positive(),
});

export const nuevoPedidoVariablesSchema = z.object({
    input: z.object({
        mesaId: z.number().int().positive(),
        items: z.array(itemNuevoPedidoSchema),
    }),
});

export const consultaPedidoVariablesSchema = z.object({
    id: z.string().min(1),
});
