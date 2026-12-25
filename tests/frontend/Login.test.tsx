// @vitest-environment jsdom

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Login } from "../../frontend/src/components/Login";

describe("Login", () => {
  it("conserva usuario y contraseña cuando falla el inicio de sesión", async () => {
    const onLogin = vi.fn().mockRejectedValue(
      new Error("No se pudo iniciar sesión."),
    );

    render(<Login onLogin={onLogin} />);

    const usuario = screen.getByLabelText("Usuario") as HTMLInputElement;
    const contrasena = screen.getByLabelText("Contraseña") as HTMLInputElement;

    fireEvent.change(usuario, { target: { value: "admin" } });
    fireEvent.change(contrasena, { target: { value: "clave123" } });

    fireEvent.click(
      screen.getByRole("button", { name: "Iniciar sesión" }),
    );

    const alerta = await screen.findByRole("alert");

    expect(alerta.textContent).toContain("No se pudo iniciar sesión.");
    expect(usuario.value).toBe("admin");
    expect(contrasena.value).toBe("clave123");
    expect(onLogin).toHaveBeenCalledWith("admin", "clave123");
  });
});