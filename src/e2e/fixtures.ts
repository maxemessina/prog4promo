import { GraphQLError } from 'graphql';

import { pool } from '../db';
import { inicializarBase } from '../inicializar';

export async function resetearDatosE2E(): Promise<void> {
  verificarEntornoTest();

  const conexion = await pool.connect();

  try {
    await conexion.query('BEGIN');
    await conexion.query('DELETE FROM pedido_items');
    await conexion.query('DELETE FROM pedidos');
    await conexion.query('DELETE FROM comentarios');
    await conexion.query('DELETE FROM productos');
    await conexion.query('DELETE FROM usuarios');
    await conexion.query('DELETE FROM mesas');
    await conexion.query(`
      SELECT setval('pedido_items_id_seq', 1, false),
             setval('pedidos_id_seq', 1, false),
             setval('comentarios_id_seq', 1, false),
             setval('productos_id_seq', 1, false),
             setval('usuarios_id_seq', 1, false),
             setval('mesas_id_seq', 1, false)
    `);
    await conexion.query('COMMIT');
  } catch (error) {
    await conexion.query('ROLLBACK');
    throw error;
  } finally {
    conexion.release();
  }
}

export async function sembrarDatosE2E(): Promise<void> {
  verificarEntornoTest();
  await pool.query(`
    INSERT INTO mesas (numero, activa)
    SELECT numero, true FROM generate_series(1, 10) AS numero
    ON CONFLICT (numero) DO UPDATE SET activa = true
  `);
  await inicializarBase();
}

function verificarEntornoTest(): void {
  if (
    process.env.NODE_ENV !== 'test' ||
    process.env.E2E_ALLOW_RESET !== 'true' ||
    process.env.DB_NAME !== 'origen_e2e'
  ) {
    throw new GraphQLError('Operación disponible únicamente en la base aislada de E2E.', {
      extensions: { code: 'FORBIDDEN' },
    });
  }
}