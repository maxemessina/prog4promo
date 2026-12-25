
import { useState } from "react";
import type { Cafe } from "../schemas/productoSchema";
import { buscarCafe } from "../dominio/buscarCafe";

interface SelectorCafeProps {
  cafes: Cafe[];
  onAgregar: (cafe: Cafe) => void;
}

export default function SelectorCafe({
  cafes,
  onAgregar,
}: SelectorCafeProps) {
  const [tipo, setTipo] = useState<Cafe["tipo"] | "">("");
  const [tamanio, setTamanio] = useState<Cafe["tamanio"] | "">("");
  const [variedad, setVariedad] = useState<
    Cafe["variedad"]["nombre"] | ""
  >("");

  const seleccionCompleta =
    tipo !== "" && tamanio !== "" && variedad !== "";

  const cafeSeleccionado = seleccionCompleta
    ? buscarCafe(cafes, tipo, tamanio, variedad)
    : undefined;

  const opciones = [
    {
      titulo: "Tipo de café",
      opciones: [
        { valor: "expreso", etiqueta: "Expreso" },
        { valor: "filtrado", etiqueta: "Filtrado" },
      ],
      seleccionado: tipo,
      cambiar: setTipo,
    },
    {
      titulo: "Tamaño",
      opciones: [
        { valor: "Pocillo", etiqueta: "Pocillo" },
        { valor: "Mediano", etiqueta: "Mediano" },
        { valor: "Taza grande", etiqueta: "Taza grande" },
      ],
      seleccionado: tamanio,
      cambiar: setTamanio,
    },
    {
      titulo: "Origen",
      opciones: [
        { valor: "Brasil", etiqueta: "Brasil" },
        { valor: "Colombia", etiqueta: "Colombia" },
        { valor: "Etiopía", etiqueta: "Etiopía" },
      ],
      seleccionado: variedad,
      cambiar: setVariedad,
    },
  ];

  return (
    <section className="card border-0 shadow-sm rounded-4 p-4">
      <div className="card-body p-0">
        <p className="text-uppercase fw-semibold small mb-2 text-secondary">
          Personalizá tu experiencia
        </p>

        <h3 className="h4 fw-bold mb-4">Elegí tu café</h3>

        {opciones.map((grupo) => (
          <div className="mb-4" key={grupo.titulo}>
            <h4 className="h6 fw-semibold mb-3">{grupo.titulo}</h4>

            <div className="d-flex flex-wrap gap-2">
              {grupo.opciones.map((opcion) => (
                <button
                  key={opcion.valor}
                  type="button"
                  className={`btn rounded-pill px-4 ${
                    grupo.seleccionado === opcion.valor
                      ? "btn-primary"
                      : "btn-outline-secondary"
                  }`}
                  onClick={() => grupo.cambiar(opcion.valor as never)}
                >
                  {opcion.etiqueta}
                </button>
              ))}
            </div>
          </div>
        ))}

        <button
          type="button"
          className="btn btn-primary rounded-pill px-4 py-2 mt-2"
          disabled={!cafeSeleccionado}
          onClick={() => {
            if (cafeSeleccionado) {
              onAgregar(cafeSeleccionado);
            }
          }}
        >
          Agregar café al carrito
        </button>
      </div>
    </section>
  );
}
