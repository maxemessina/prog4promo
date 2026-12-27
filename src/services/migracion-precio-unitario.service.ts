import type { QueryResult, QueryResultRow } from 'pg';

export interface ConexionSql {
  query: <T extends QueryResultRow = QueryResultRow>(
    sql: string,
    parametros?: unknown[],
  ) => Promise<QueryResult<T>>;
}

export const SQL_AMPLIAR_PRECIO_UNITARIO =
  'ALTER TABLE pedido_items ALTER COLUMN precio_unitario TYPE NUMERIC(12, 2)';

export const SQL_REVERTIR_PRECIO_UNITARIO =
  'ALTER TABLE pedido_items ALTER COLUMN precio_unitario TYPE NUMERIC(10, 2)';

const SQL_INSPECCIONAR_COLUMNA = `
  SELECT
    CASE WHEN a.atttypmod > 4 THEN ((a.atttypmod - 4) >> 16) & 65535 ELSE NULL END AS precision,
    CASE WHEN a.atttypmod > 4 THEN (a.atttypmod - 4) & 65535 ELSE NULL END AS escala
  FROM pg_attribute a
  JOIN pg_class c ON c.oid = a.attrelid
  WHERE c.relname = 'pedido_items'
    AND pg_table_is_visible(c.oid)
    AND a.attname = 'precio_unitario'
    AND a.attnum > 0
    AND NOT a.attisdropped
  LIMIT 1
`;

const SQL_CONTAR_INCOMPATIBLES_ROLLBACK = `
  SELECT COUNT(*)::int AS incompatibles
  FROM pedido_items
  WHERE precio_unitario < -99999999.99 OR precio_unitario > 99999999.99
`;

export async function aplicarMigracionPrecioUnitario(
  conexion: ConexionSql,
): Promise<{
  aplicada: boolean;
  precisionAnterior: number | null;
  escalaAnterior: number | null;
}> {
  const { rows } = await conexion.query<{
    precision: number | null;
    escala: number | null;
  }>(SQL_INSPECCIONAR_COLUMNA);

  const actual = rows[0];
  const precisionAnterior = actual?.precision ?? null;
  const escalaAnterior = actual?.escala ?? null;

  if (precisionAnterior !== null && precisionAnterior >= 12 && escalaAnterior === 2) {
    return { aplicada: false, precisionAnterior, escalaAnterior };
  }

  await conexion.query(SQL_AMPLIAR_PRECIO_UNITARIO);
  return { aplicada: true, precisionAnterior, escalaAnterior };
}

export async function revertirMigracionPrecioUnitario(
  conexion: ConexionSql,
): Promise<{
  revertida: boolean;
  incompatibles: number;
}> {
  const { rows } = await conexion.query<{ incompatibles: number }>(
    SQL_CONTAR_INCOMPATIBLES_ROLLBACK,
  );

  const incompatibles = Number(rows[0]?.incompatibles ?? 0);
  if (incompatibles > 0) {
    return { revertida: false, incompatibles };
  }

  await conexion.query(SQL_REVERTIR_PRECIO_UNITARIO);
  return { revertida: true, incompatibles: 0 };
}
