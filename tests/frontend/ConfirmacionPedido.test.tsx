// @vitest-environment jsdom

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ConfirmacionPedido } from "../../frontend/src/components/ConfirmacionPedido";
import type { PedidoItem } from "../../frontend/src/schemas/pedidoSchema";

describe("ConfirmacionPedido", () => {
    it("conserva el carrito y permite reintentar si falla la mutación GraphQL", async () => {
        const items: PedidoItem[] = [
            { productoId: 1, cantidad: 2 },
        ];

        const crearPedido = vi.fn().mockRejectedValue(
            new Error("No se pudo confirmar el pedido."),
        );
        const vaciarCarrito = vi.fn();
        const obtenerPedido = vi.fn();

        render(
            <ConfirmacionPedido
                mesaId={1}
                items={items}
                crearPedido={crearPedido}
                obtenerPedido={obtenerPedido}
                vaciarCarrito={vaciarCarrito}
            />,
        );

        fireEvent.click(
            screen.getByRole("button", { name: "Confirmar pedido" }),
        );

        const alerta = await screen.findByRole("alert");
        expect(alerta.textContent).toContain(
            "No se pudo confirmar el pedido.",
        );

        expect(crearPedido).toHaveBeenCalledWith(1, items);
        expect(vaciarCarrito).not.toHaveBeenCalled();

        await waitFor(() => {
            const boton = screen.getByRole("button", {
                name: "Confirmar pedido",
            });
            expect(boton.hasAttribute("disabled")).toBe(false);
        });
    });
});