
import { vi, describe, it, expect } from "vitest";
import type { QueryResult, QueryResultRow } from "pg";
import type { ContextoGraphql } from "../src/graphql/contexto";
import { crearLoaders } from "../src/graphql/loaders";
import { queryResolvers } from "../src/graphql/resolvers/query";
import type { Request, Response } from "express";

interface PedidoRowTest extends QueryResultRow {
  id: number;
  mesa_id: number | null;
  mesa_numero: number | null;
  estado: string;
  total: string;
  creado_en: Date;
  item_id: number | null;
  producto_id: number | null;
  cantidad: number | null;
  precio_unitario: string | null;
  producto_nombre: string | null;
  producto_tipo: string | null;
  producto_variedad: string | null;
  producto_tamano: string | null;
  producto_gramos: number | null;
  producto_precio_base: string | null;
  producto_precio_por_gramo: string | null;
}

type QueryMock = (
  text: string,
  values?: unknown[]
) => Promise<QueryResult<PedidoRowTest>>;

const { mockQuery } = vi.hoisted(() => ({
  mockQuery: vi.fn<QueryMock>(),
}));

vi.mock("../src/db", () => ({
  pool: {
    query: mockQuery,
  },
}));

describe("Auditoría N+1 en Query.pedidos", () => {
  it("debe ejecutar una sola consulta SQL para obtener la lista de pedidos", async () => {
    const mockRows: PedidoRowTest[] = Array.from(
      { length: 20 },
      (_, i) => ({
        id: i + 1,
        mesa_id: 1,
        mesa_numero: 1,
        estado: "abierto",
        total: "17220",
        creado_en: new Date(),
        item_id: i + 1,
        producto_id: 1,
        cantidad: 1,
        precio_unitario: "1000",
        producto_nombre: `Producto ${i}`,
        producto_tipo: "espresso",
        producto_variedad: "Colombia",
        producto_tamano: "mediano",
        producto_gramos: 20,
        producto_precio_base: "2500",
        producto_precio_por_gramo: "180",
      })
    );

    mockQuery.mockResolvedValue({
      rows: mockRows,
      rowCount: 20,
      command: "SELECT",
      oid: 0,
      fields: [],
    });

    const context: ContextoGraphql = {
      sesion: {
        usuario: {
          rol: "admin",
          id: 1,
          username: "admin",
          nombre: "Admin",
        },
        creadaEn: Date.now(),
        expiraEn: Date.now() + 60000,
        csrfToken: "token",
      },
      req: {} as Request,
      res: {} as Response,
      loaders: crearLoaders(),
      validarCsrf: () => undefined,
    };

    await queryResolvers.pedidos(
  {},
  { limit: 20 },
  context
);
    expect(mockQuery).toHaveBeenCalledTimes(1);
  });
});
