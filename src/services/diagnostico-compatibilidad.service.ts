import type { QueryResult, QueryResultRow } from 'pg';

import {
  calcularPrecioGraphql,
  centavosAEnteroGraphql,
  MAX_INT_GRAPHQL,
  parsearImporteCentavos,
} from '../catalogo';
import type { Numerico } from '../tipos';

export interface ConexionSoloLectura {
  query: <T extends QueryResultRow = QueryResultRow>(
    sql: string,
    parametros?: unknown[],
  ) => Promise<QueryResult<T>>;
}

interface ProductoDiagnosticoRow {
  id: number;
  nombre: string | null;
  tipo: string | null;
  variedad: string | null;
  tamano: string | null;
  gramos: number | null;
  precio_base: Numerico;
  precio_por_gramo: Numerico;
  descripcion: string | null;
  activo: boolean;
}

interface PedidoDiagnosticoRow {
  id: number;
  total: Numerico;
}

interface ItemDiagnosticoRow {
  id: number;
  pedido_id: number;
  producto_id: number;
  cantidad: number;
  precio_unitario: Numerico;
}

export interface ResultadoDiagnosticoCompatibilidad {
  compatible: boolean;
  soloLectura: true;
  productosActivosIncompatibles: Array<{ id: number; motivos: string[] }>;
  productosInactivosVinculadosIncompatibles: Array<{ id: number; motivos: string[] }>;
  pedidosIncompatibles: Array<{ id: number; motivos: string[] }>;
  itemsHistoricosIncompatibles: Array<{ itemId: number; pedidoId: number; motivos: string[] }>;
  resumen: {
    productosActivosEvaluados: number;
    productosActivosIncompatibles: number;
    productosInactivosVinculadosEvaluados: number;
    productosInactivosVinculadosIncompatibles: number;
    pedidosEvaluados: number;
    pedidosIncompatibles: number;
    itemsEvaluados: number;
    itemsIncompatibles: number;
  };
}

const TIPOS_VALIDOS = new Set(['espresso', 'filtrado', 'pasteleria']);
const VARIEDADES_VALIDAS = new Set(['Brasil', 'Colombia', 'Etiopía']);
const MAX_COMPONENTE_CENTAVOS = 9999999999n;

export function contarUnidadesUtf16(texto: string): number {
  return texto.length;
}

function evaluarProducto(producto: ProductoDiagnosticoRow, validarLimitesEscritura: boolean): string[] {
  const motivos: string[] = [];

  if (typeof producto.nombre !== 'string' || producto.nombre.trim().length === 0) {
    motivos.push('NOMBRE_INVALIDO');
  } else if (validarLimitesEscritura && contarUnidadesUtf16(producto.nombre) > 120) {
    motivos.push('NOMBRE_EXCEDE_UTF16');
  }

  if (typeof producto.tipo !== 'string' || !TIPOS_VALIDOS.has(producto.tipo)) {
    motivos.push('TIPO_INVALIDO');
  }

  if (producto.variedad !== null && !VARIEDADES_VALIDAS.has(producto.variedad)) {
    motivos.push('VARIEDAD_INVALIDA');
  }

  if (
    validarLimitesEscritura &&
    producto.tamano !== null &&
    contarUnidadesUtf16(producto.tamano) > 40
  ) {
    motivos.push('TAMANIO_EXCEDE_UTF16');
  }

  if (
    validarLimitesEscritura &&
    typeof producto.descripcion === 'string' &&
    contarUnidadesUtf16(producto.descripcion) > 2000
  ) {
    motivos.push('DESCRIPCION_EXCEDE_UTF16');
  }

  if (
    producto.gramos !== null &&
    (!Number.isInteger(producto.gramos) || producto.gramos < 0 || producto.gramos > MAX_INT_GRAPHQL)
  ) {
    motivos.push('GRAMOS_INVALIDOS');
  }

  const baseCentavos = parsearImporteCentavos(producto.precio_base);
  const porGramoCentavos = parsearImporteCentavos(producto.precio_por_gramo);
  if (
    validarLimitesEscritura &&
    (
      baseCentavos === null ||
      baseCentavos < 0n ||
      baseCentavos > MAX_COMPONENTE_CENTAVOS ||
      porGramoCentavos === null ||
      porGramoCentavos < 0n ||
      porGramoCentavos > MAX_COMPONENTE_CENTAVOS
    )
  ) {
    motivos.push('COMPONENTES_PRECIO_INVALIDOS');
  }

  const precioGraphql = calcularPrecioGraphql({
    gramos: producto.gramos,
    precio_base: producto.precio_base,
    precio_por_gramo: producto.precio_por_gramo,
  });
  if (precioGraphql === null) {
    motivos.push('PRECIO_NO_REPRESENTABLE');
  }

  return motivos;
}

export async function diagnosticarCompatibilidadHistorica(
  conexion: ConexionSoloLectura,
): Promise<ResultadoDiagnosticoCompatibilidad> {
  const [activosRes, inactivosRes, pedidosRes, itemsRes] = await Promise.all([
    conexion.query<ProductoDiagnosticoRow>(
      `SELECT id, nombre, tipo, variedad, tamano, gramos, precio_base, precio_por_gramo, descripcion, activo
       FROM productos
       WHERE activo = true
       ORDER BY id`,
    ),
    conexion.query<ProductoDiagnosticoRow>(
      `SELECT DISTINCT p.id, p.nombre, p.tipo, p.variedad, p.tamano, p.gramos,
              p.precio_base, p.precio_por_gramo, p.descripcion, p.activo
       FROM productos p
       JOIN pedido_items pi ON pi.producto_id = p.id
       WHERE p.activo = false
       ORDER BY p.id`,
    ),
    conexion.query<PedidoDiagnosticoRow>(
      'SELECT id, total FROM pedidos ORDER BY id',
    ),
    conexion.query<ItemDiagnosticoRow>(
      'SELECT id, pedido_id, producto_id, cantidad, precio_unitario FROM pedido_items ORDER BY id',
    ),
  ]);

  const productosActivosIncompatibles: Array<{ id: number; motivos: string[] }> = [];
  for (const producto of activosRes.rows) {
    const motivos = evaluarProducto(producto, true);
    if (motivos.length > 0) {
      productosActivosIncompatibles.push({ id: producto.id, motivos });
    }
  }

  const productosInactivosVinculadosIncompatibles: Array<{ id: number; motivos: string[] }> = [];
  for (const producto of inactivosRes.rows) {
    const motivos = evaluarProducto(producto, false);
    if (motivos.length > 0) {
      productosInactivosVinculadosIncompatibles.push({ id: producto.id, motivos });
    }
  }

  const pedidosIncompatibles: Array<{ id: number; motivos: string[] }> = [];
  for (const pedido of pedidosRes.rows) {
    const totalCentavos = parsearImporteCentavos(pedido.total);
    if (totalCentavos === null || centavosAEnteroGraphql(totalCentavos) === null) {
      pedidosIncompatibles.push({ id: pedido.id, motivos: ['TOTAL_NO_REPRESENTABLE'] });
    }
  }

  const itemsHistoricosIncompatibles: Array<{ itemId: number; pedidoId: number; motivos: string[] }> = [];
  for (const item of itemsRes.rows) {
    const precioCentavos = parsearImporteCentavos(item.precio_unitario);
    if (!Number.isInteger(item.cantidad) || item.cantidad < 0 || precioCentavos === null) {
      itemsHistoricosIncompatibles.push({
        itemId: item.id,
        pedidoId: item.pedido_id,
        motivos: ['SUBTOTAL_NO_REPRESENTABLE'],
      });
      continue;
    }
    const subtotalCentavos = BigInt(item.cantidad) * precioCentavos;
    if (centavosAEnteroGraphql(subtotalCentavos) === null) {
      itemsHistoricosIncompatibles.push({
        itemId: item.id,
        pedidoId: item.pedido_id,
        motivos: ['SUBTOTAL_NO_REPRESENTABLE'],
      });
    }
  }

  const compatible =
    productosActivosIncompatibles.length === 0 &&
    productosInactivosVinculadosIncompatibles.length === 0 &&
    pedidosIncompatibles.length === 0 &&
    itemsHistoricosIncompatibles.length === 0;

  return {
    compatible,
    soloLectura: true,
    productosActivosIncompatibles,
    productosInactivosVinculadosIncompatibles,
    pedidosIncompatibles,
    itemsHistoricosIncompatibles,
    resumen: {
      productosActivosEvaluados: activosRes.rows.length,
      productosActivosIncompatibles: productosActivosIncompatibles.length,
      productosInactivosVinculadosEvaluados: inactivosRes.rows.length,
      productosInactivosVinculadosIncompatibles: productosInactivosVinculadosIncompatibles.length,
      pedidosEvaluados: pedidosRes.rows.length,
      pedidosIncompatibles: pedidosIncompatibles.length,
      itemsEvaluados: itemsRes.rows.length,
      itemsIncompatibles: itemsHistoricosIncompatibles.length,
    },
  };
}
