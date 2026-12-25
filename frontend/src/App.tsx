
import { useEffect, useState } from "react";
import { leerMesaDesdeBusqueda } from "./dominio/mesa";
import { useMenu } from "./menu/useMenu";
import SelectorCafe from "./components/SelectorCafe";
import TarjetaPasteleria from "./components/TarjetaPasteleria";
import { CarritoProvider, useCarrito } from "./context/carritoContext";
import { Carrito } from "./components/carrito";
import { ConfirmacionPedido } from "./components/ConfirmacionPedido";
import { Login } from "./components/Login";
import {
  cerrarSesion,
  crearPedido,
  iniciarSesion,
  obtenerPedido,
  obtenerUsuarioActual,
  type Usuario,
} from "./api/api";
import type { Cafe, Pasteleria } from "./schemas/productoSchema";
import type { PedidoItem } from "./schemas/pedidoSchema";

export default function App() {
  return (
    <CarritoProvider>
      <Autenticacion />
    </CarritoProvider>
  );
}

function Autenticacion() {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    let activo = true;

    obtenerUsuarioActual()
      .then((usuarioActual) => {
        if (activo) {
          setUsuario(usuarioActual);
          setError(null);
        }
      })
      .catch((errorDesconocido) => {
        if (activo) {
          setError(
            errorDesconocido instanceof Error
              ? errorDesconocido.message
              : "No se pudo consultar la sesión.",
          );
        }
      })
      .finally(() => {
        if (activo) {
          setCargando(false);
        }
      });

    return () => {
      activo = false;
    };
  }, [intento]);

  async function manejarLogin(nombre: string, contrasena: string) {
    const usuarioAutenticado = await iniciarSesion(nombre, contrasena);
    setUsuario(usuarioAutenticado);
    setError(null);
  }

  async function manejarLogout() {
    try {
      const sesionCerrada = await cerrarSesion();

      if (sesionCerrada) {
        setUsuario(null);
        setError(null);
      } else {
        setError("No se pudo cerrar la sesión.");
      }
    } catch (errorDesconocido) {
      setError(
        errorDesconocido instanceof Error
          ? errorDesconocido.message
          : "No se pudo cerrar la sesión.",
      );
    }
  }

  if (cargando) {
    return <p role="status">Consultando sesión...</p>;
  }

  if (error && usuario === null) {
    return (
      <main className="container py-4">
        <p role="alert">{error}</p>
        <button
          type="button"
          onClick={() => {
            setCargando(true);
            setIntento((actual) => actual + 1);
          }}
        >
          Reintentar
        </button>
      </main>
    );
  }

  if (!usuario) {
    return <Login onLogin={manejarLogin} />;
  }

  const puedeCrearPedido = ["CLIENTE", "MOZO", "ADMIN"].includes(usuario.rol);

  return (
    <>
      {error && <p role="alert">{error}</p>}
      <MenuConCarrito
        usuario={usuario}
        puedeCrearPedido={puedeCrearPedido}
        onCerrarSesion={manejarLogout}
      />
    </>
  );
}

type MenuConCarritoProps = {
  usuario: Usuario;
  puedeCrearPedido: boolean;
  onCerrarSesion: () => void;
};

function MenuConCarrito({
  usuario,
  puedeCrearPedido,
  onCerrarSesion,
}: MenuConCarritoProps) {
  const mesa = leerMesaDesdeBusqueda(window.location.search);
  const { estado, reintentar } = useMenu();

  const {
    carrito,
    agregarProducto,
    vaciarCarrito,
  } = useCarrito();

  const items: PedidoItem[] = carrito.map((item) => ({
    productoId: item.producto.id,
    cantidad: item.cantidad,
  }));

  const cafes =
    estado.estado === "listo"
      ? estado.productos.filter(
        (producto): producto is Cafe =>
          producto.tipo === "expreso" ||
          producto.tipo === "filtrado",
      )
      : [];

  const pasteleria =
    estado.estado === "listo"
      ? estado.productos.filter(
        (producto): producto is Pasteleria =>
          producto.tipo === "pasteleria",
      )
      : [];

  return (
    <main className="container py-4">

      <header className="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3 mb-5">
        <div>
          <h1 className="display-5 fw-bold mb-1">Cafetería Origen</h1>
          <h2 className="h4 text-secondary mb-0">
            {mesa ? `Mesa ${mesa}` : "Retiro en barra"}
          </h2>
        </div>

        <div className="d-flex align-items-center gap-3">
          <div className="text-md-end">
            <span className="small text-secondary d-block">
              Sesión iniciada
            </span>
            <strong>{usuario.usuario}</strong>
          </div>

          <button
            type="button"
            className="btn btn-outline-secondary rounded-pill px-3"
            onClick={onCerrarSesion}
          >
            Cerrar sesión
          </button>
        </div>
      </header>


      {estado.estado === "cargando" && (
        <p role="status">Cargando menú...</p>
      )}

      {estado.estado === "error" && (
        <div role="alert">
          <p>{estado.mensaje}</p>
          <button type="button" onClick={reintentar}>
            Reintentar
          </button>
        </div>
      )}

      {estado.estado === "listo" && (
        <>
          {cafes.length > 0 && (
            <SelectorCafe
              cafes={cafes}
              onAgregar={agregarProducto}
            />
          )}

          {pasteleria.length > 0 && (
            <section className="mt-4">
              <h3>Pastelería</h3>

              <div className="row g-3">
                {pasteleria.map((producto) => (
                  <div
                    className="col-12 col-sm-6 col-lg-4"
                    key={producto.id}
                  >
                    <TarjetaPasteleria
                      producto={producto}
                      onAgregar={agregarProducto}
                    />
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      <section className="mt-4">
        <Carrito />

        {puedeCrearPedido ? (
          <ConfirmacionPedido
            mesaId={mesa}
            items={items}
            crearPedido={crearPedido}
            obtenerPedido={obtenerPedido}
            vaciarCarrito={vaciarCarrito}
          />
        ) : (
          <p>Tu rol no tiene permiso para confirmar pedidos.</p>
        )}
      </section>
    </main>
  );
}
