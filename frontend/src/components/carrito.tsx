
import { useCarrito } from "../context/carritoContext";
import { formatearPrecio } from "../dominio/formatearPrecio";

export function Carrito() {
  const {
    carrito,
    subtotal,
    sumarProducto,
    restarProducto,
    quitarProducto,
  } = useCarrito();

  return (
    <section className="card border-0 shadow-sm rounded-4 p-4">
      <div className="card-body p-0">
        <p className="text-uppercase fw-semibold small text-secondary mb-2">
          Tu selección
        </p>

        <h2 className="h3 fw-bold mb-4">Tu carrito</h2>

        {carrito.length === 0 ? (
          <div className="text-center py-4">
            <div className="display-4 mb-3">☕</div>
            <p className="text-secondary mb-0">
              Tu carrito está vacío. ¡Elegí algo rico del menú!
            </p>
          </div>
        ) : (
          <>
            <div className="d-flex flex-column gap-3">
              {carrito.map((item) => (
                <article
                  key={item.producto.id}
                  className="border rounded-3 p-3"
                >
                  <div className="d-flex justify-content-between align-items-start gap-3">
                    <div>
                      <h3 className="h6 fw-bold mb-1">
                        {item.producto.nombre}
                      </h3>

                      <p className="small text-secondary mb-2">
                        Subtotal:{" "}
                        {formatearPrecio(
                          item.producto.precio * item.cantidad,
                        )}
                      </p>
                    </div>

                    <button
                      type="button"
                      className="btn btn-sm btn-outline-danger"
                      aria-label={`Quitar ${item.producto.nombre}`}
                      onClick={() => quitarProducto(item.producto.id)}
                    >
                      Quitar
                    </button>
                  </div>

                  <div className="d-flex align-items-center gap-3">
                    <button
                      type="button"
                      className="btn btn-outline-secondary rounded-circle"
                      aria-label={`Disminuir cantidad de ${item.producto.nombre}`}
                      onClick={() => restarProducto(item.producto.id)}
                    >
                      −
                    </button>

                    <span className="fw-semibold">
                      {item.cantidad}
                    </span>

                    <button
                      type="button"
                      className="btn btn-outline-secondary rounded-circle"
                      aria-label={`Aumentar cantidad de ${item.producto.nombre}`}
                      onClick={() => sumarProducto(item.producto.id)}
                    >
                      +
                    </button>
                  </div>
                </article>
              ))}
            </div>

            <div className="d-flex justify-content-between align-items-center border-top mt-4 pt-3">
              <span className="fw-semibold">Total</span>
              <strong className="fs-4 text-primary">
                {formatearPrecio(subtotal)}
              </strong>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
