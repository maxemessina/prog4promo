import { GraphQLError } from 'graphql';

import { pool } from '../db';
import { inicializarBase } from '../inicializar';

export async function resetearDatosE2E(): Promise<void> {
  verificarEntornoTest();

  const conexion = await pool.connect();

  try {
    await conexion.query('BEGIN');
    await conexion.query(`
      TRUNCATE TABLE
        pedido_items,
        pedidos,
        comentarios
      RESTART IDENTITY CASCADE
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
  await inicializarBase();
}

function verificarEntornoTest(): void {
  if (process.env.NODE_ENV !== 'test') {
    throw new GraphQLError('Operación disponible únicamente en entorno de test.', {
      extensions: { code: 'FORBIDDEN' },
    });
  }
}