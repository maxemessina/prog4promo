import { pool } from '../db';
import { calcularPrecio, calcularPrecioGraphql, MAX_INT_GRAPHQL } from '../catalogo';
import { calcularSubtotal } from './pedidos.service';
import type {
  Numerico,
  Producto,
  ProductoConPrecio,
} from '../tipos';

export interface ItemPedidoGraphql {
  productoId: number | string;
  cantidad: number;
}

export interface NuevoPedidoGraphql {
  mesaId?: number | null;
  items: ItemPedidoGraphql[];
}

interface MesaPedido {
  id: number;
  numero: number;
  activa: boolean;
}

interface PedidoPersistidoGraphql {
  id: number;
  mesa: string | null;
  cliente: string | null;
  estado: string;
  total: Numerico;
  creado_en: Date;
}

interface ItemPedidoPersistidoGraphql {
  id: number;
  pedido_id: number;
  producto_id: number;
  cantidad: number;
  precio_unitario: Numerico;
  producto_id_completo: number;
  producto_nombre: string;
  producto_tipo: Producto['tipo'];
  producto_variedad: Producto['variedad'];
  producto_tamano: string | null;
  producto_gramos: number | null;
  producto_precio_base: Numerico;
  producto_precio_por_gramo: Numerico;
  producto_descripcion: string;
  producto_activo: boolean;
}

export interface ItemPedidoResultadoGraphql {
  id: number;
  pedido_id: number;
  producto_id: number;
  cantidad: number;
  precio_unitario: number;
  subtotal: number;
  producto: ProductoConPrecio;
}

export interface PedidoResultadoGraphql {
  id: number;
  mesa_id: number | null;
  mesa_numero: number | null;
  mesa: string | null;
  cliente: string | null;
  estado: string;
  total: number;
  creado_en: Date;
  items: ItemPedidoResultadoGraphql[];
}

function validationError(message: string): Error {
  const error = new Error(message);
  error.name = 'ValidationError';
  return error;
}

function validateInput(input: NuevoPedidoGraphql): void {
  if (!Array.isArray(input.items) || input.items.length < 1) {
    throw validationError('El pedido debe contener al menos un producto.');
  }
  if (input.items.length > 20) {
    throw validationError('El pedido no puede contener más de 20 productos.');
  }

  if (
    input.mesaId !== undefined &&
    input.mesaId !== null &&
    (!Number.isInteger(input.mesaId) || input.mesaId <= 0)
  ) {
    throw validationError('La mesa no es válida.');
  }

  for (const item of input.items) {
    if (
      typeof item !== 'object' ||
      item === null ||
      Array.isArray(item)
    ) {
      throw validationError('El producto solicitado no es válido.');
    }

    if (!Number.isInteger(item.cantidad) || item.cantidad < 1 || item.cantidad > 20) {
      throw validationError('La cantidad debe ser un entero entre 1 y 20.');
    }

    const productoId =
      typeof item.productoId === 'string'
        ? Number(item.productoId)
        : item.productoId;

    if (!Number.isInteger(productoId) || productoId <= 0) {
      throw validationError('El producto solicitado no es válido.');
    }
  }
}

export async function crearPedidoGraphql(
  input: NuevoPedidoGraphql,
  username: string,
): Promise<PedidoResultadoGraphql> {
  validateInput(input);

  if (typeof username !== 'string' || username.trim().length === 0) {
    throw validationError('No hay un usuario autenticado válido.');
  }

  const conexion = await pool.connect();
  let transactionStarted = false;
  let committed = false;

  try {
    await conexion.query('BEGIN');
    transactionStarted = true;

    let mesa: MesaPedido | null = null;
    if (input.mesaId !== undefined && input.mesaId !== null) {
      const result = await conexion.query<MesaPedido>(
        'SELECT id, numero, activa FROM mesas WHERE id = $1',
        [input.mesaId],
      );
      mesa = result.rows[0] || null;

      if (!mesa || !mesa.activa) {
        throw validationError('La mesa no existe o no está activa.');
      }
    }

    const ids = [...new Set(input.items.map((item) => (
      typeof item.productoId === 'string'
        ? Number(item.productoId)
        : item.productoId
    )))];

    const productosResult = await conexion.query<Producto>(
      'SELECT * FROM productos WHERE id = ANY($1::int[]) AND activo = true ORDER BY id FOR SHARE',
      [ids],
    );

    const productosPorId = new Map(
      productosResult.rows.map((producto) => [producto.id, producto]),
    );

    if (productosPorId.size !== ids.length) {
      throw validationError('Uno o más productos no existen o no están activos.');
    }

    const limiteInt = BigInt(MAX_INT_GRAPHQL);
    let totalExacto = 0n;

    const filas = input.items.map((item) => {
      const productoId =
        typeof item.productoId === 'string'
          ? Number(item.productoId)
          : item.productoId;
      const producto = productosPorId.get(productoId);

      if (!producto) {
        throw validationError('El producto solicitado no existe o no está activo.');
      }

      const precioUnitario = calcularPrecioGraphql(producto);
      if (precioUnitario === null) {
        throw validationError('El precio del producto no es representable para un pedido.');
      }

      const subtotal = BigInt(precioUnitario) * BigInt(item.cantidad);
      if (subtotal < 0n || subtotal > limiteInt) {
        throw validationError('El subtotal del pedido supera el límite permitido.');
      }

      totalExacto += subtotal;
      if (totalExacto > limiteInt) {
        throw validationError('El total del pedido supera el límite permitido.');
      }

      return {
        productoId,
        cantidad: item.cantidad,
        precioUnitario,
      };
    });

    const total = Number(totalExacto);
    const mesaTexto = mesa ? String(mesa.numero) : null;

    const pedidoResult = await conexion.query<PedidoPersistidoGraphql>(
      `INSERT INTO pedidos (mesa_id, mesa, cliente, estado, total)
       VALUES ($1, $2, $3, 'abierto', $4)
       RETURNING id, mesa, cliente, estado, total, creado_en`,
      [mesa?.id ?? null, mesaTexto, username, total],
    );

    const pedido = pedidoResult.rows[0];
    if (!pedido) {
      throw new Error('No se pudo crear el pedido.');
    }

    for (const fila of filas) {
      await conexion.query(
        `INSERT INTO pedido_items (pedido_id, producto_id, cantidad, precio_unitario)
         VALUES ($1, $2, $3, $4)`,
        [pedido.id, fila.productoId, fila.cantidad, fila.precioUnitario],
      );
    }

    const itemsResult = await conexion.query<ItemPedidoPersistidoGraphql>(
      `SELECT
         pi.id,
         pi.pedido_id,
         pi.producto_id,
         pi.cantidad,
         pi.precio_unitario,
         pr.id AS producto_id_completo,
         pr.nombre AS producto_nombre,
         pr.tipo AS producto_tipo,
         pr.variedad AS producto_variedad,
         pr.tamano AS producto_tamano,
         pr.gramos AS producto_gramos,
         pr.precio_base AS producto_precio_base,
         pr.precio_por_gramo AS producto_precio_por_gramo,
         pr.descripcion AS producto_descripcion,
         pr.activo AS producto_activo
       FROM pedido_items pi
       JOIN productos pr ON pr.id = pi.producto_id
       WHERE pi.pedido_id = $1`,
      [pedido.id],
    );

    await conexion.query('COMMIT');
    transactionStarted = false;
    committed = true;

    const items = itemsResult.rows.map((item): ItemPedidoResultadoGraphql => {
      const precioBase = Number(item.producto_precio_base);
      const precioPorGramo = Number(item.producto_precio_por_gramo);
      const producto: ProductoConPrecio = {
        id: item.producto_id_completo,
        nombre: item.producto_nombre,
        tipo: item.producto_tipo,
        variedad: item.producto_variedad,
        tamano: item.producto_tamano,
        gramos: item.producto_gramos,
        precio_base: precioBase,
        precio_por_gramo: precioPorGramo,
        descripcion: item.producto_descripcion,
        activo: item.producto_activo,
        precio: calcularPrecio({
          gramos: item.producto_gramos,
          precio_por_gramo: precioPorGramo,
          precio_base: precioBase,
        }),
      };

      return {
        id: item.id,
        pedido_id: item.pedido_id,
        producto_id: item.producto_id,
        cantidad: item.cantidad,
        precio_unitario: Number(item.precio_unitario),
        subtotal: calcularSubtotal(item.cantidad, item.precio_unitario),
        producto,
      };
    });

    return {
      id: pedido.id,
      mesa_id: mesa?.id ?? null,
      mesa_numero: mesa?.numero ?? null,
      mesa: pedido.mesa,
      cliente: pedido.cliente,
      estado: pedido.estado,
      total: Number(pedido.total),
      creado_en: pedido.creado_en,
      items,
    };
  } catch (error) {
    if (transactionStarted && !committed) {
      try {
        await conexion.query('ROLLBACK');
      } catch {
        // Se mantiene el error original de la operación fallida.
      }
    }
    throw error;
  } finally {
    conexion.release();
  }
}
