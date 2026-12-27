
import { randomBytes } from "node:crypto";
import request from "supertest";
import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";
import type { QueryResult, QueryResultRow } from "pg";
import type { ContextoGraphql } from "../src/graphql/contexto";
import { crearLoaders } from "../src/graphql/loaders";
import { queryResolvers } from "../src/graphql/resolvers/query";
import type { Request, Response } from "express";
import app from "../src/app";
import { sesiones } from "../src/middleware/sesion";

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
  beforeEach(() => {
    mockQuery.mockReset();
  });

  afterEach(() => {
    sesiones.clear();
  });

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

  it("CA-1: la misma consulta GraphQL de 1 y 20 pedidos no aumenta las consultas SQL simuladas", async () => {
    const idSesion = randomBytes(32).toString("hex");
    const ahora = Date.now();
    sesiones.set(idSesion, {
      usuario: { rol: "admin", id: 1, username: "admin-prueba", nombre: null },
      creadaEn: ahora,
      expiraEn: ahora + 60_000,
      csrfToken: randomBytes(32).toString("hex"),
    });

    const conteos: number[] = [];
    for (const cantidad of [1, 20]) {
      const rows: PedidoRowTest[] = Array.from({ length: cantidad }, (_, indice) => ({
        id: indice + 1,
        mesa_id: indice + 1,
        mesa_numero: indice + 1,
        estado: "abierto",
        total: "1000",
        creado_en: new Date("2026-01-01T00:00:00Z"),
        item_id: indice + 1,
        producto_id: indice + 1,
        cantidad: 1,
        precio_unitario: "1000",
        producto_nombre: `Producto ${indice + 1}`,
        producto_tipo: "espresso",
        producto_variedad: "Colombia",
        producto_tamano: "mediano",
        producto_gramos: 20,
        producto_precio_base: "2500",
        producto_precio_por_gramo: "180",
      }));
      mockQuery.mockClear();
      mockQuery.mockResolvedValue({
        rows, rowCount: cantidad, command: "SELECT", oid: 0, fields: [],
      });

      const respuesta = await request(app).post("/graphql")
        .set("Cookie", `sid=${idSesion}`)
        .send({
          query: `query Pedidos($limite: Int) {
            pedidos(limit: $limite) {
              id mesa { id numero } items { cantidad producto { id nombre } }
            }
          }`,
          variables: { limite: cantidad },
        });

      expect(respuesta.body.errors).toBeUndefined();
      expect(respuesta.body.data.pedidos).toHaveLength(cantidad);
      for (const [indice, pedido] of respuesta.body.data.pedidos.entries()) {
        expect(pedido.mesa.id).toBe(String(indice + 1));
        expect(pedido.items[0].producto.id).toBe(String(indice + 1));
      }
      conteos.push(mockQuery.mock.calls.length);
    }

    expect(conteos[0]).toBeLessThanOrEqual(4);
    expect(conteos[1]).toBeLessThanOrEqual(4);
    expect(conteos[1]).toBe(conteos[0]);
  });
});
