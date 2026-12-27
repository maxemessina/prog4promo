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
    
    // Obtenemos un token CSRF válido por GraphQL
    const csrfRes = await agente
      .post("/graphql")
      .send({ query: "query TokenCsrf { tokenCsrf }" });
    const token = csrfRes.body.data.tokenCsrf;

    for (let i = 0; i < 6; i++) {
      const res = await agente.post("/graphql")
        .set("X-CSRF-Token", token)
        .send({
          query: "mutation Login($usuario: String!, $contrasena: String!) { login(usuario: $usuario, contrasena: $contrasena) { id } }",
          variables: {
            usuario: "testuser",
            contrasena: "wrong-password",
          },
        });
      
      if (i < 5) {
        expect(res.body.errors[0].extensions.code).toBe("UNAUTHENTICATED");
      } else {
        expect(res.body.errors[0].extensions.code).toBe("TOO_MANY_REQUESTS");
      }
    }
  });
});