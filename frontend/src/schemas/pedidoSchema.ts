
import { z } from 'zod';

// Modelo de pedido utilizado por los componentes React.
const pedidoItemSchema = z.object({
    productoId: z.number().int().positive(),
    cantidad: z.number().int().positive(),
});

export const pedidoSchema = z.object({
    id: z.number().int().positive(),
    mesaId: z.number().int().positive().optional(),
    items: z.array(pedidoItemSchema).min(1),
    estado: z.string().min(1),
    total: z.number().nonnegative(),
});

export const pedidoCreadoSchema = pedidoSchema;

export type PedidoItem = z.infer<typeof pedidoItemSchema>;
export type Pedido = z.infer<typeof pedidoSchema>;

// Respuesta GraphQL de un pedido.
const estadoPedidoGraphqlSchema = z.enum([
    'PENDIENTE',
    'EN_PREPARACION',
    'LISTO',
    'ENTREGADO',
    'CANCELADO',
]);

const pedidoGraphqlSchema = z.object({
    id: z.string(),
    mesa: z.object({
        id: z.string(),
        numero: z.number(),
    }).nullable(),
    estado: estadoPedidoGraphqlSchema,
    items: z.array(
        z.object({
            producto: z.object({
                id: z.string(),
            }),
            cantidad: z.number().int().positive(),
            subtotal: z.number().nonnegative(),
        })
    ).min(1),
    total: z.number().nonnegative(),
});

export const crearPedidoGraphqlRespuestaSchema = z.object({
    crearPedido: pedidoGraphqlSchema,
});

export const obtenerPedidoGraphqlRespuestaSchema = z.object({
    pedido: pedidoGraphqlSchema.nullable(),
});

// Variables de las operaciones GraphQL.
const itemNuevoPedidoSchema = z.object({
    productoId: z.string().min(1),
    cantidad: z.number().int().positive(),
});

export const nuevoPedidoVariablesSchema = z.object({
    input: z.object({
        mesaId: z.number().int().positive().optional(),
        items: z.array(itemNuevoPedidoSchema).min(1),
    }),
});

export const consultaPedidoVariablesSchema = z.object({
    id: z.string().min(1),
});
