import * as db from "../db";
import { calcularPrecio } from "../catalogo";
import type { Numerico, Pedido, PedidoConItems, PedidoItem, Producto } from "../tipos";

export interface PedidoMesaRow {
  id: number;
  mesa_id: number | null;
  mesa: string | null;
  cliente: string | null;
  estado: string;
  total: Numerico;
  creado_en: Date;
  item_id: number | null;
  pedido_id: number | null;
  producto_id: number | null;
  cantidad: number | null;
  precio_unitario: Numerico | null;
  producto_nombre: string | null;
  producto_tipo: string | null;
  producto_variedad: string | null;
  producto_tamano: string | null;
  producto_gramos: number | null;
  producto_precio_base: Numerico | null;
  producto_precio_por_gramo: Numerico | null;
  producto_descripcion: string | null;
  producto_activo: boolean | null;
}

export interface PedidosMesaKey {
  mesaId: number;
  estado: string | null;
  limit: number;
}

export async function listarFilasPorMesas(keys: readonly PedidosMesaKey[]) {
  const { rows } = await db.pool.query<PedidoMesaRow & { solicitud_id: number }>(
    `WITH solicitudes AS (
       SELECT mesa_id, estado, limite, ordinalidad
       FROM unnest($1::integer[], $2::text[], $3::integer[])
       WITH ORDINALITY AS s(mesa_id, estado, limite, ordinalidad)
     ),
     pedidos_seleccionados AS (
       SELECT s.ordinalidad, p.*
       FROM solicitudes s
       JOIN LATERAL (
         SELECT p.*
         FROM pedidos p
         WHERE p.mesa_id = s.mesa_id
           AND (s.estado IS NULL OR p.estado = s.estado)
         ORDER BY p.id DESC
         LIMIT s.limite
       ) p ON true
     )
     SELECT
       ps.ordinalidad AS solicitud_id,
       ps.id,
       ps.mesa_id,
       ps.mesa,
       ps.cliente,
       ps.estado,
       ps.total,
       ps.creado_en,
       pi.id AS item_id,
       pi.pedido_id,
       pi.producto_id,
       pi.cantidad,
       pi.precio_unitario,
       pr.nombre AS producto_nombre,
       pr.tipo AS producto_tipo,
       pr.variedad AS producto_variedad,
       pr.tamano AS producto_tamano,
       pr.gramos AS producto_gramos,
       pr.precio_base AS producto_precio_base,
       pr.precio_por_gramo AS producto_precio_por_gramo,
       pr.descripcion AS producto_descripcion,
       pr.activo AS producto_activo
     FROM pedidos_seleccionados ps
     LEFT JOIN pedido_items pi ON pi.pedido_id = ps.id
     LEFT JOIN productos pr ON pr.id = pi.producto_id
     ORDER BY ps.ordinalidad, ps.id DESC, pi.id`,
    [
      keys.map((key) => key.mesaId),
      keys.map((key) => key.estado),
      keys.map((key) => key.limit),
    ],
  );
  return rows;
}

/** Un renglón del pedido, tal como llega en el cuerpo de la petición. */
export interface ItemPedido {
  productoId: number;
  cantidad: number;
}

/** Pedido nuevo, tal como llega en el cuerpo de la petición. */
export interface NuevoPedido {
  mesa: string;
  cliente: string;
  items: ItemPedido[];
}

/** Id tal como llega en la URL (texto) o ya convertido. */
type Id = number | string;

function validarItemPedido(item: ItemPedido): void {
  if (typeof item !== "object" || item === null || Array.isArray(item)) {
    const error = new Error("El producto solicitado no es válido.");
    error.name = "ValidationError";
    throw error;
  }

  if (
    !Number.isInteger(item.cantidad) ||
    item.cantidad < 1 ||
    item.cantidad > 100
  ) {
    const error = new Error("La cantidad debe ser un entero entre 1 y 100.");
    error.name = "ValidationError";
    throw error;
  }

  if (!Number.isInteger(item.productoId) || item.productoId <= 0) {
    const error = new Error("El producto solicitado no es válido.");
    error.name = "ValidationError";
    throw error;
  }
}

/**
 * Crea un pedido a partir de una lista de items { productoId, cantidad }.
 * Total = suma de calcularPrecio(producto) x cantidad
 */

export async function crear({
  mesa,
  cliente,
  items,
}: NuevoPedido): Promise<PedidoConItems | null> {
  if (!Array.isArray(items) || items.length === 0) {
    const error = new Error("El pedido debe contener al menos un producto.");
    error.name = "ValidationError";
    throw error;
  }
  if (items.length > 50) {
    const error = new Error("El pedido no puede contener más de 50 productos.");
    error.name = "ValidationError";
    throw error;
  }

  if (
    typeof mesa !== "string" ||
    mesa.trim().length === 0 ||
    mesa.trim().length > 20
  ) {
    const error = new Error("La mesa no es válida.");
    error.name = "ValidationError";
    throw error;
  }

  if (
    typeof cliente !== "string" ||
    cliente.trim().length === 0 ||
    cliente.trim().length > 100
  ) {
    const error = new Error("El nombre del cliente no es válido.");
    error.name = "ValidationError";
    throw error;
  }

  const filas: {
    productoId: number;
    cantidad: number;
    precioUnitario: number;
  }[] = [];

  for (const item of items) {
    validarItemPedido(item);

    const producto = await buscarProducto(item.productoId);

    if (!producto) {
      const error = new Error("El producto solicitado no existe.");
      error.name = "ValidationError";
      throw error;
    }

    const precioUnitario = calcularPrecio(producto);

    filas.push({
      productoId: producto.id,
      cantidad: item.cantidad,
      precioUnitario,
    });
  }

  const total = filas.reduce(
    (acc, f) => acc + f.precioUnitario * f.cantidad,
    0,
  );

  const { rows } = await db.query<Pedido>(
    `INSERT INTO pedidos (mesa, cliente, estado, total)
     VALUES ($1, $2, 'abierto', $3)
     RETURNING *`,
    [mesa, cliente, total],
  );

  const pedido = rows[0];

  for (const fila of filas) {
    await db.query(
      `INSERT INTO pedido_items (pedido_id, producto_id, cantidad, precio_unitario)
       VALUES ($1, $2, $3, $4)`,
      [pedido.id, fila.productoId, fila.cantidad, fila.precioUnitario],
    );
  }

  return obtenerConItems(pedido.id);
}

/** Busca un producto por id (helper interno). */
async function buscarProducto(productoId: number): Promise<Producto> {
  const { rows } = await db.query<Producto>(
    "SELECT * FROM productos WHERE id = $1",
    [productoId],
  );
  return rows[0];
}
/** Lista pedidos (con filtro opcional por mesa). */
export async function listar(mesa?: string): Promise<Pedido[]> {
  let sql = "SELECT * FROM pedidos";
  const valores: unknown[] = [];

  if (mesa) {
    sql += " WHERE mesa = $1";
    valores.push(mesa);
  }

  sql += " ORDER BY id DESC";

  const { rows } = await db.query<Pedido>(sql, valores);
  return rows;
}
/** Devuelve un pedido con sus items. */
export async function obtenerConItems(id: Id): Promise<PedidoConItems | null> {
  const { rows: pedidos } = await db.query<Pedido>(
    "SELECT * FROM pedidos WHERE id = $1",
    [id],
  );
  const pedido = pedidos[0];
  if (!pedido) return null;

  const { rows: items } = await db.query<PedidoItem>(
    `SELECT pi.*, pr.nombre AS producto_nombre
       FROM pedido_items pi
       JOIN productos pr ON pr.id = pi.producto_id
      WHERE pi.pedido_id = $1`,
    [id],
  );

  return { ...pedido, items };
}

/** Cambia el estado de un pedido. */
export async function cambiarEstado(
  id: Id,
  estado: string,
): Promise<Pedido | null> {
  const { rows } = await db.query<Pedido>(
    "UPDATE pedidos SET estado = $1 WHERE id = $2 RETURNING *",
    [estado, id],
  );
  return rows[0] || null;
}
