
import { z } from 'zod';

import {
    productosGraphqlRespuestaSchema,
    productosSchema,
    type Producto,
} from '../schemas/productoSchema';

import {
    pedidoSchema,
    crearPedidoGraphqlRespuestaSchema,
    obtenerPedidoGraphqlRespuestaSchema,
    nuevoPedidoVariablesSchema,
    consultaPedidoVariablesSchema,
    type Pedido,
    type PedidoItem,
} from '../schemas/pedidoSchema';

// Cliente GraphQL compartido del proyecto.
declare global {
    interface Window {
        consultar: (
            operacion: string,
            variables?: Record<string, unknown>,
        ) => Promise<unknown>;
    }
}

// Operaciones GraphQL.

const CONSULTA_PRODUCTOS = `
    query ProductosMenuTP3 {
        productos {
            id
            tipo
            nombre
            tamanio
            gramosCafe
            precio
            variedad {
                nombre
                descripcion
            }
        }
    }
`;

const MUTACION_CREAR_PEDIDO = `
    mutation CrearPedidoMenuTP3($input: NuevoPedidoInput!) {
        crearPedido(input: $input) {
            id
            mesa {
                id
                numero
            }
            estado
            items {
                producto {
                    id
                }
                cantidad
                subtotal
            }
            total
        }
    }
`;

const CONSULTA_PEDIDO = `
    query PedidoMenuTP3($id: ID!) {
        pedido(id: $id) {
            id
            mesa {
                id
                numero
            }
            estado
            items {
                producto {
                    id
                }
                cantidad
                subtotal
            }
            total
        }
    }
`;

const CONSULTA_USUARIO = `
    query YoMenuTP3 {
        yo {
            id
            usuario
            rol
        }
    }
`;

const MUTACION_LOGIN = `
    mutation LoginMenuTP3($usuario: String!, $contrasena: String!) {
        login(usuario: $usuario, contrasena: $contrasena) {
            id
            usuario
            rol
        }
    }
`;

const MUTACION_LOGOUT = `
    mutation LogoutMenuTP3 {
        logout
    }
`;

// Validaciones de autenticación.

const usuarioSchema = z.object({
    id: z.string(),
    usuario: z.string(),
    rol: z.enum(['ADMIN', 'BARISTA', 'MOZO', 'CLIENTE']),
});

const consultarUsuarioGraphqlRespuestaSchema = z.object({
    yo: usuarioSchema.nullable(),
});

const loginGraphqlRespuestaSchema = z.object({
    login: usuarioSchema,
});

const logoutGraphqlRespuestaSchema = z.object({
    logout: z.boolean(),
});

export type Usuario = z.infer<typeof usuarioSchema>;

// Catálogo.

export async function obtenerProductos(): Promise<Producto[]> {
    const respuesta = await window.consultar(CONSULTA_PRODUCTOS, {});

    const datos = productosGraphqlRespuestaSchema.parse(respuesta);

    const productosNormalizados = datos.productos.map((producto) => {
        if (producto.tipo === 'PASTELERIA') {
            return {
                id: producto.id,
                tipo: 'pasteleria' as const,
                nombre: producto.nombre,
                precio: producto.precio,
            };
        }

        return {
            id: producto.id,
            tipo: producto.tipo.toLowerCase() as 'expreso' | 'filtrado',
            nombre: producto.nombre,
            tamanio: producto.tamanio,
            gramosCafe: producto.gramosCafe,
            variedad: producto.variedad,
            precio: producto.precio,
        };
    });

    return productosSchema.parse(productosNormalizados);
}

// Pedidos.

export async function crearPedido(
    mesaId: number | undefined,
    items: PedidoItem[],
): Promise<Pedido> {
    const variables = nuevoPedidoVariablesSchema.parse({
        input: {
            ...(mesaId === undefined ? {} : { mesaId }),
            items: items.map((item) => ({
                productoId: String(item.productoId),
                cantidad: item.cantidad,
            })),
        },
    });

    const respuesta = await window.consultar(
        MUTACION_CREAR_PEDIDO,
        variables,
    );

    const datos = crearPedidoGraphqlRespuestaSchema.parse(respuesta);
    const pedido = datos.crearPedido;

    return pedidoSchema.parse({
        id: Number(pedido.id),
        ...(pedido.mesa === null
            ? {}
            : { mesaId: Number(pedido.mesa.id) }),
        items: pedido.items.map((item) => ({
            productoId: Number(item.producto.id),
            cantidad: item.cantidad,
        })),
        estado: pedido.estado.toLowerCase(),
        total: pedido.total,
    });
}

export async function obtenerPedido(id: number | string): Promise<Pedido> {
    const variables = consultaPedidoVariablesSchema.parse({
        id: String(id),
    });

    const respuesta = await window.consultar(
        CONSULTA_PEDIDO,
        variables,
    );

    const datos = obtenerPedidoGraphqlRespuestaSchema.parse(respuesta);
    const pedido = datos.pedido;
    if (!pedido) {
        throw new Error('El pedido solicitado no existe.');
    }

    return pedidoSchema.parse({
        id: Number(pedido.id),
        ...(pedido.mesa === null
            ? {}
            : { mesaId: Number(pedido.mesa.id) }),
        items: pedido.items.map((item) => ({
            productoId: Number(item.producto.id),
            cantidad: item.cantidad,
        })),
        estado: pedido.estado.toLowerCase(),
        total: pedido.total,
    });
}

// Autenticación.

export async function obtenerUsuarioActual(): Promise<Usuario | null> {
    const respuesta = await window.consultar(CONSULTA_USUARIO, {});

    const datos = consultarUsuarioGraphqlRespuestaSchema.parse(respuesta);

    return datos.yo;
}

const loginVariablesSchema = z.object({
    usuario: z.string().trim().min(1, 'El usuario es obligatorio.'),
    contrasena: z.string().min(1, 'La contraseña es obligatoria.'),
});

export async function iniciarSesion(
    usuario: string,
    contrasena: string,
): Promise<Usuario> {
    const variables = loginVariablesSchema.parse({
        usuario,
        contrasena,
    });

    const respuesta = await window.consultar(MUTACION_LOGIN, variables);

    const datos = loginGraphqlRespuestaSchema.parse(respuesta);

    return datos.login;
}

export async function cerrarSesion(): Promise<boolean> {
    const respuesta = await window.consultar(MUTACION_LOGOUT, {});

    const datos = logoutGraphqlRespuestaSchema.parse(respuesta);

    return datos.logout;
}
