import * as db from '../db';
import type { Numerico } from '../tipos';

export interface Facturacion {
  facturado: string;
  pedidos: string;
}

export interface ProductoMasVendido {
  id: number;
  nombre: string;
  tipo: string;
  unidades: string;
}

export interface VentaPorVariedad {
  variedad: string | null;
  nombre: string;
  unidades: Numerico;
  total: Numerico;
}

export interface VentaPorVariedadPaginada {
  producto_id: number;
  variedad: string;
  nombre: string;
  unidades: string;
  total: string;
}

export interface CantidadPorTipo {
  tipo: string;
  unidades: string;
}

export interface ReporteOrigen {
  origen: string;
  unidades: number;
  facturado: number;
}

const variedadesPermitidas = ['Brasil', 'Colombia', 'Etiopía'];

/**
 * Servicio de reportes.
 *
 * -----------------------------------------------------------------------------
 * FALLA — Inyección SQL (OWASP A03:2021)
 * -----------------------------------------------------------------------------
 * El reporte de ventas por origen concatena el origen recibido en la consulta.
 * Es el punto ideal para observar un UNION: el atacante puede elegir qué
 * columnas devuelve la consulta y terminar leyendo tablas que la app
 * nunca debería exponer (por ejemplo, la tabla de usuarios).
 *
 * Corrección: parametrizar la consulta y validar el origen contra una lista
 * blanca (Brasil / Colombia / Etiopía).
 * -----------------------------------------------------------------------------
 */

/** Facturación total: suma de los totales de todos los pedidos. */
export async function facturacion(): Promise<Facturacion> {
  const { rows } = await db.query<Facturacion>(
    'SELECT COALESCE(SUM(total), 0)::text AS facturado, COUNT(*)::text AS pedidos FROM pedidos'
  );
  return rows[0];
}

/** Cantidad vendida por producto, agrupada por tipo. */
export async function cantidadVendidaPorTipoExacta(): Promise<CantidadPorTipo[]> {
  const { rows } = await db.query<CantidadPorTipo>(
    `SELECT pr.tipo, SUM(pi.cantidad)::text AS unidades
       FROM pedido_items pi
       JOIN productos pr ON pr.id = pi.producto_id
      GROUP BY pr.tipo
      ORDER BY SUM(pi.cantidad) DESC`
  );
  return rows;
}

export async function cantidadVendidaPorTipo(): Promise<Record<string, number>> {
  const rows = await cantidadVendidaPorTipoExacta();
  const resultado: Record<string, number> = {};
  for (const fila of rows) {
    resultado[fila.tipo] = Number(fila.unidades);
  }
  return resultado;
}

/** Producto más vendido. */
export async function masVendido(): Promise<ProductoMasVendido | null> {
  const { rows } = await db.query<ProductoMasVendido>(
    `SELECT pr.id, pr.nombre, pr.tipo, SUM(pi.cantidad)::text AS unidades
       FROM pedido_items pi
       JOIN productos pr ON pr.id = pi.producto_id
      GROUP BY pr.id, pr.nombre, pr.tipo
      ORDER BY SUM(pi.cantidad) DESC, pr.id ASC
      LIMIT 1`
  );
  return rows[0] || null;
}

/** Ventas por origen (variedad). */
export async function ventasPorVariedad(variedad: string): Promise<VentaPorVariedad[]> {
  if (!variedadesPermitidas.includes(variedad)) {
    return [];
  }

  const sql = `
    SELECT pr.variedad, pr.nombre, SUM(pi.cantidad) AS unidades,
           SUM(pi.cantidad * pi.precio_unitario) AS total
      FROM pedido_items pi
      JOIN productos pr ON pr.id = pi.producto_id
     GROUP BY pr.variedad, pr.nombre
    HAVING pr.variedad = $1`;

  const { rows } = await db.query<VentaPorVariedad>(sql, [variedad]);
  return rows;
}

export async function ventasPorVariedadPaginadas(
  variedad: string,
  despuesProductoId: number,
  limite: number,
): Promise<VentaPorVariedadPaginada[]> {
  if (!variedadesPermitidas.includes(variedad)) {
    return [];
  }

  const { rows } = await db.query<VentaPorVariedadPaginada>(
    `SELECT pr.id AS producto_id, pr.variedad, pr.nombre,
            SUM(pi.cantidad)::text AS unidades,
            SUM(pi.cantidad * pi.precio_unitario)::text AS total
       FROM pedido_items pi
       JOIN productos pr ON pr.id = pi.producto_id
      WHERE pr.variedad = $1 AND pr.id > $2
      GROUP BY pr.id, pr.variedad, pr.nombre
      ORDER BY pr.id
      LIMIT $3`,
    [variedad, despuesProductoId, limite],
  );
  return rows;
}

/** Ticket promedio por pedido. */
export async function ticketPromedio(): Promise<{ promedio: string }> {
  const { rows } = await db.query<{ promedio: string }>(
    'SELECT COALESCE(AVG(total), 0)::text AS promedio FROM pedidos'
  );
  return rows[0];
}
/** Reporte de ventas agrupadas por origen dentro de un período. */
export async function reportePorOrigen(
  desde: string | null,
  hasta: string | null,
  limite: number,
): Promise<ReporteOrigen[]> {
  const { rows } = await db.query<ReporteOrigen>(
    `SELECT
       pr.variedad AS origen,
       SUM(pi.cantidad)::int AS unidades,
       ROUND(SUM(pi.cantidad * pi.precio_unitario))::int AS facturado
     FROM pedido_items pi
     JOIN pedidos p ON p.id = pi.pedido_id
     JOIN productos pr ON pr.id = pi.producto_id
     WHERE pr.variedad IS NOT NULL
       AND ($1::date IS NULL OR p.creado_en >= $1::date)
       AND ($2::date IS NULL OR p.creado_en < ($2::date + INTERVAL '1 day'))
     GROUP BY pr.variedad
     ORDER BY pr.variedad
     LIMIT $3`,
    [desde, hasta, limite],
  );

  return rows;
}
