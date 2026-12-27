import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { QueryResult, QueryResultRow } from 'pg';
import { describe, expect, it, vi } from 'vitest';

interface ConexionConsulta {
  query: <T extends QueryResultRow = QueryResultRow>(
    sql: string,
    parametros?: unknown[],
  ) => Promise<QueryResult<T>>;
}

interface ModuloMigracion {
  SQL_AMPLIAR_PRECIO_UNITARIO: string;
  SQL_REVERTIR_PRECIO_UNITARIO: string;
  aplicarMigracionPrecioUnitario: (
    conexion: ConexionConsulta,
  ) => Promise<{
    aplicada: boolean;
    precisionAnterior: number | null;
    escalaAnterior: number | null;
  }>;
  revertirMigracionPrecioUnitario: (
    conexion: ConexionConsulta,
  ) => Promise<{
    revertida: boolean;
    incompatibles: number;
  }>;
}

interface ResultadoDiagnosticoCompatibilidad {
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

interface ModuloDiagnostico {
  contarUnidadesUtf16: (texto: string) => number;
  diagnosticarCompatibilidadHistorica: (
    conexion: ConexionConsulta,
  ) => Promise<ResultadoDiagnosticoCompatibilidad>;
}

async function cargarModulo<T>(rutaRelativa: string): Promise<T> {
  const rutaAbsoluta = path.join(process.cwd(), rutaRelativa);
  expect(existsSync(rutaAbsoluta), `Falta implementar ${rutaRelativa}`).toBe(true);
  const url = pathToFileURL(rutaAbsoluta).href;
  return (await import(/* @vite-ignore */ url)) as T;
}

function crearConexion(
  responder: (sql: string) => QueryResult<QueryResultRow>,
): ConexionConsulta {
  return {
    async query<T extends QueryResultRow = QueryResultRow>(
      sql: string,
    ): Promise<QueryResult<T>> {
      return responder(sql) as unknown as QueryResult<T>;
    },
  };
}

describe('04-crear-pedido CA-12: ampliacion y rollback seguro de pedido_items.precio_unitario', () => {
  it('CA-12: el esquema inicial define pedido_items.precio_unitario como NUMERIC(12, 2)', () => {
    const esquema = readFileSync(
      path.join(process.cwd(), 'docker', 'initdb', '01-esquema.sql'),
      'utf8',
    );
    expect(esquema).toMatch(/precio_unitario\s+NUMERIC\(\s*12\s*,\s*2\s*\)/i);
  });

  it('CA-12: aplica la migracion sobre bases existentes y es idempotente si ya esta ampliada', async () => {
    const migracion = await cargarModulo<ModuloMigracion>(
      'src/services/migracion-precio-unitario.service.ts',
    );

    const ejecutadas: string[] = [];
    const conexionAntigua = crearConexion((sql) => {
      ejecutadas.push(sql);
      if (sql.includes('pg_attribute')) {
        return {
          rows: [{ precision: 10, escala: 2 }],
          rowCount: 1,
          command: 'SELECT',
          oid: 0,
          fields: [],
        };
      }
      return { rows: [], rowCount: 0, command: 'ALTER', oid: 0, fields: [] };
    });

    const primero = await migracion.aplicarMigracionPrecioUnitario(conexionAntigua);
    expect(primero).toEqual({ aplicada: true, precisionAnterior: 10, escalaAnterior: 2 });
    expect(ejecutadas.some((sql) => /ALTER\s+TABLE\s+pedido_items\s+ALTER\s+COLUMN\s+precio_unitario\s+TYPE\s+NUMERIC\(\s*12\s*,\s*2\s*\)/i.test(sql))).toBe(true);

    const ejecutadasYaMigrada: string[] = [];
    const conexionMigrada = crearConexion((sql) => {
      ejecutadasYaMigrada.push(sql);
      if (sql.includes('pg_attribute')) {
        return {
          rows: [{ precision: 12, escala: 2 }],
          rowCount: 1,
          command: 'SELECT',
          oid: 0,
          fields: [],
        };
      }
      return { rows: [], rowCount: 0, command: 'ALTER', oid: 0, fields: [] };
    });

    const segundo = await migracion.aplicarMigracionPrecioUnitario(conexionMigrada);
    expect(segundo).toEqual({ aplicada: false, precisionAnterior: 12, escalaAnterior: 2 });
    expect(ejecutadasYaMigrada.some((sql) => /ALTER\s+TABLE/i.test(sql))).toBe(false);
  });

  it('CA-12: permite rollback si todos los precios entran en NUMERIC(10,2) y lo impide si alguno excede 99999999.99', async () => {
    const migracion = await cargarModulo<ModuloMigracion>(
      'src/services/migracion-precio-unitario.service.ts',
    );

    const sqlCompatible: string[] = [];
    const conexionCompatible = crearConexion((sql) => {
      sqlCompatible.push(sql);
      if (sql.includes('COUNT')) {
        return {
          rows: [{ incompatibles: 0 }],
          rowCount: 1,
          command: 'SELECT',
          oid: 0,
          fields: [],
        };
      }
      return { rows: [], rowCount: 0, command: 'ALTER', oid: 0, fields: [] };
    });

    const ok = await migracion.revertirMigracionPrecioUnitario(conexionCompatible);
    expect(ok).toEqual({ revertida: true, incompatibles: 0 });
    expect(sqlCompatible.some((sql) => /ALTER\s+TABLE\s+pedido_items\s+ALTER\s+COLUMN\s+precio_unitario\s+TYPE\s+NUMERIC\(\s*10\s*,\s*2\s*\)/i.test(sql))).toBe(true);

    const sqlBloqueado: string[] = [];
    const conexionBloqueada = crearConexion((sql) => {
      sqlBloqueado.push(sql);
      if (sql.includes('COUNT')) {
        return {
          rows: [{ incompatibles: 1 }],
          rowCount: 1,
          command: 'SELECT',
          oid: 0,
          fields: [],
        };
      }
      return { rows: [], rowCount: 0, command: 'ALTER', oid: 0, fields: [] };
    });

    const bloqueado = await migracion.revertirMigracionPrecioUnitario(conexionBloqueada);
    expect(bloqueado).toEqual({ revertida: false, incompatibles: 1 });
    expect(sqlBloqueado.some((sql) => /ALTER\s+TABLE/i.test(sql))).toBe(false);
  });
});

describe('38-compatibilidad-historica CA-1 y CA-2: diagnostico de solo lectura sin alterar historicos', () => {
  it('CA-1: identifica incompatibilidades por categoria, incluye productos inactivos vinculados y no modifica ni expone datos privados', async () => {
    const diagnostico = await cargarModulo<ModuloDiagnostico>(
      'src/services/diagnostico-compatibilidad.service.ts',
    );

    const consultas: string[] = [];
    const conexion = crearConexion((sql) => {
      consultas.push(sql);
      if (sql.includes('FROM productos') && sql.includes('activo = true')) {
        return {
          rows: [
            {
              id: 1,
              nombre: 'Espresso Valido',
              tipo: 'espresso',
              variedad: 'Colombia',
              tamano: 'Mediano',
              gramos: 27,
              precio_base: '2500.00',
              precio_por_gramo: '180.00',
              descripcion: 'Ok',
              activo: true,
            },
            {
              id: 2,
              nombre: 'Producto Fraccionario Privado',
              tipo: 'espresso',
              variedad: 'Brasil',
              tamano: 'Pocillo',
              gramos: 1,
              precio_base: '10.25',
              precio_por_gramo: '0.00',
              descripcion: 'Confidencial',
              activo: true,
            },
          ],
          rowCount: 2,
          command: 'SELECT',
          oid: 0,
          fields: [],
        };
      }
      if (sql.includes('FROM productos') && sql.includes('activo = false')) {
        return {
          rows: [
            {
              id: 3,
              nombre: 'Inactivo Historico Invalido',
              tipo: 'espresso',
              variedad: 'Brasil',
              tamano: 'Pocillo',
              gramos: 1,
              precio_base: '99.50',
              precio_por_gramo: '0.00',
              descripcion: 'Viejo',
              activo: false,
            },
          ],
          rowCount: 1,
          command: 'SELECT',
          oid: 0,
          fields: [],
        };
      }
      if (sql.includes('FROM pedidos')) {
        return {
          rows: [
            { id: 10, total: '100.00' },
            { id: 11, total: '100.50' },
          ],
          rowCount: 2,
          command: 'SELECT',
          oid: 0,
          fields: [],
        };
      }
      if (sql.includes('FROM pedido_items')) {
        return {
          rows: [
            { id: 100, pedido_id: 10, producto_id: 3, cantidad: 2, precio_unitario: '50.00' },
            { id: 101, pedido_id: 11, producto_id: 1, cantidad: 1, precio_unitario: '100.50' },
          ],
          rowCount: 2,
          command: 'SELECT',
          oid: 0,
          fields: [],
        };
      }
      throw new Error(`Consulta no esperada: ${sql}`);
    });

    const resultado = await diagnostico.diagnosticarCompatibilidadHistorica(conexion);

    expect(resultado.soloLectura).toBe(true);
    expect(resultado.compatible).toBe(false);
    expect(consultas.every((sql) => /^\s*SELECT\b/i.test(sql))).toBe(true);
    expect(resultado.productosActivosIncompatibles.map((p) => p.id)).toEqual([2]);
    expect(resultado.productosInactivosVinculadosIncompatibles.map((p) => p.id)).toEqual([3]);
    expect(resultado.pedidosIncompatibles.map((p) => p.id)).toEqual([11]);
    expect(resultado.itemsHistoricosIncompatibles.map((i) => i.itemId)).toEqual([101]);
    expect(JSON.stringify(resultado)).not.toContain('Producto Fraccionario Privado');
    expect(JSON.stringify(resultado)).not.toContain('Confidencial');
  });

  it('CA-2: cuenta unidades UTF-16 y acepta subtotales historicos enteros con precio unitario fraccionario', async () => {
    const diagnostico = await cargarModulo<ModuloDiagnostico>(
      'src/services/diagnostico-compatibilidad.service.ts',
    );

    expect(diagnostico.contarUnidadesUtf16(`${'a'.repeat(119)}😀`)).toBe(121);

    const conexion = crearConexion((sql) => {
      if (sql.includes('FROM productos') && sql.includes('activo = true')) {
        return {
          rows: [
            {
              id: 5,
              nombre: `${'a'.repeat(119)}😀`,
              tipo: 'espresso',
              variedad: 'Colombia',
              tamano: `${'t'.repeat(39)}😀`,
              gramos: 10,
              precio_base: '1000.00',
              precio_por_gramo: '10.00',
              descripcion: `${'d'.repeat(1999)}😀`,
              activo: true,
            },
          ],
          rowCount: 1,
          command: 'SELECT',
          oid: 0,
          fields: [],
        };
      }
      if (sql.includes('FROM productos') && sql.includes('activo = false')) {
        return { rows: [], rowCount: 0, command: 'SELECT', oid: 0, fields: [] };
      }
      if (sql.includes('FROM pedidos')) {
        return {
          rows: [{ id: 20, total: '41.00' }],
          rowCount: 1,
          command: 'SELECT',
          oid: 0,
          fields: [],
        };
      }
      if (sql.includes('FROM pedido_items')) {
        return {
          rows: [{ id: 200, pedido_id: 20, producto_id: 5, cantidad: 4, precio_unitario: '10.25' }],
          rowCount: 1,
          command: 'SELECT',
          oid: 0,
          fields: [],
        };
      }
      throw new Error(`Consulta no esperada: ${sql}`);
    });

    const resultado = await diagnostico.diagnosticarCompatibilidadHistorica(conexion);

    expect(resultado.productosActivosIncompatibles).toHaveLength(1);
    expect(resultado.productosActivosIncompatibles[0].id).toBe(5);
    expect(resultado.productosActivosIncompatibles[0].motivos).toEqual(
      expect.arrayContaining([
        'NOMBRE_EXCEDE_UTF16',
        'TAMANIO_EXCEDE_UTF16',
        'DESCRIPCION_EXCEDE_UTF16',
      ]),
    );
    expect(resultado.itemsHistoricosIncompatibles).toEqual([]);
    expect(resultado.pedidosIncompatibles).toEqual([]);
  });
});
