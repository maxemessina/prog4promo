import { useState } from "react";

type LoginProps = {
  onLogin: (usuario: string, contrasena: string) => Promise<void>;
};

export function Login({ onLogin }: LoginProps) {
  const [usuario, setUsuario] = useState("");
  const [contrasena, setContrasena] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  async function manejarEnvio(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setError(null);
    setCargando(true);

    try {
      await onLogin(usuario, contrasena);
    } catch (errorDesconocido) {
      setError(
        errorDesconocido instanceof Error
          ? errorDesconocido.message
          : "No se pudo iniciar sesión.",
      );
    } finally {
      setCargando(false);
    }
  }

  return (
    <main className="container py-4">
      <section className="mx-auto" style={{ maxWidth: "420px" }}>
        <h1>Iniciar sesión</h1>

        <form onSubmit={manejarEnvio}>
          <div className="mb-3">
            <label htmlFor="usuario" className="form-label">
              Usuario
            </label>
            <input
              id="usuario"
              className="form-control"
              value={usuario}
              onChange={(evento) => setUsuario(evento.target.value)}
              required
            />
          </div>

          <div className="mb-3">
            <label htmlFor="contrasena" className="form-label">
              Contraseña
            </label>
            <input
              id="contrasena"
              type="password"
              className="form-control"
              value={contrasena}
              onChange={(evento) => setContrasena(evento.target.value)}
              required
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            disabled={cargando}
          >
            {cargando ? "Ingresando..." : "Iniciar sesión"}
          </button>

          {error && <p role="alert" className="mt-3">{error}</p>}
        </form>
      </section>
    </main>
  );
}