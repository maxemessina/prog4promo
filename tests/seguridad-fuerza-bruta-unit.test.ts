import { describe, it, expect, vi } from "vitest";
import request from "supertest";
import app from "../src/app";
import * as usuarios from "../src/services/usuarios.service";

vi.mock("../src/services/usuarios.service", () => ({
  autenticar: vi.fn(),
}));

describe("Seguridad · Fuerza bruta (Unitario)", () => {
  it("debe aplicar rate limiting tras 5 intentos fallidos", async () => {
    vi.mocked(usuarios.autenticar).mockResolvedValue(null);

    const agente = request.agent(app);
    
    // Obtenemos un token CSRF válido
    const csrfRes = await agente.get("/api/csrf-token");
    const token = csrfRes.body.token;

    for (let i = 0; i < 6; i++) {
      const res = await agente.post("/api/auth/login")
        .set("X-CSRF-Token", token)
        .send({
          username: "testuser",
          password: "wrong-password",
        });
      
      if (i < 5) {
        expect(res.status).toBe(401);
      } else {
        expect(res.status).toBe(429);
      }
    }
  });
});