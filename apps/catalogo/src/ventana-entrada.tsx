import { useCallback, useEffect, useState } from "react";
import { X } from "lucide-react";
import type { DisenoPublicoCatalogo } from "@gestion/contracts";

import { useAbrirDestino } from "./usar-destino";
import { imagenDeDiseno } from "./lib/api";
import { tocaVentanaDeEntrada } from "./lib/ventana-entrada";

const almacen = (cada: "VISITA" | "DIA") => {
  try {
    return cada === "DIA" ? window.localStorage : window.sessionStorage;
  } catch {
    return undefined;
  }
};

/**
 * Ventana de promo al entrar al catálogo (SISTEMA-189): una imagen o un texto
 * con un botón. Sale una vez por visita o una vez por día, un momento después
 * de abrir la página para no frenar la carga. Si cambia la promo, vuelve a
 * salir. En la vista previa del editor se ve mientras se la edita.
 */
export function VentanaEntrada({
  slug,
  diseno,
  editando = false,
  enVistaPrevia = false,
}: {
  slug: string;
  diseno: DisenoPublicoCatalogo;
  /** La están editando en la gestión: siempre a la vista. */
  editando?: boolean;
  enVistaPrevia?: boolean;
}) {
  const entrada = diseno.ventanaEntrada;
  const { abrir, ventana } = useAbrirDestino(slug, diseno.conCatalogo);
  const [abierta, setAbierta] = useState(false);
  const hay = Boolean(
    entrada?.visible && (entrada.imagen || entrada.titulo || entrada.texto),
  );
  const clave = `catalogo-entrada:${slug}`;
  const huella = entrada
    ? [entrada.imagen, entrada.titulo, entrada.texto].join("|")
    : "";
  const cada = entrada?.cada ?? "DIA";
  useEffect(() => {
    if (!hay || enVistaPrevia) return;
    if (!tocaVentanaDeEntrada(almacen(cada)?.getItem(clave), huella, cada))
      return;
    const espera = window.setTimeout(() => setAbierta(true), 900);
    return () => window.clearTimeout(espera);
  }, [hay, enVistaPrevia, cada, clave, huella]);
  const visible = hay && (enVistaPrevia ? editando : abierta);

  const cerrar = useCallback(() => {
    setAbierta(false);
    try {
      almacen(cada)?.setItem(
        clave,
        JSON.stringify({ huella, dia: new Date().toDateString() }),
      );
    } catch {
      // Sin almacenamiento: vuelve a salir la próxima vez.
    }
  }, [cada, clave, huella]);
  useEffect(() => {
    if (!visible) return;
    const tecla = (event: KeyboardEvent) => {
      if (event.key === "Escape") cerrar();
    };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [visible, cerrar]);

  if (!entrada || !visible) return ventana;
  const seguir = () => {
    cerrar();
    if (entrada.boton?.destino) abrir(entrada.boton.destino);
  };
  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={entrada.titulo || "Promoción"}
        onClick={cerrar}
        className="velo-carrito fixed inset-0 z-[65] flex items-center justify-center bg-slate-900/60 p-4"
      >
        <div
          onClick={(event) => event.stopPropagation()}
          className="relative flex max-h-[88dvh] w-full max-w-[600px] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        >
          <button
            type="button"
            aria-label="Cerrar"
            onClick={cerrar}
            className="absolute right-2.5 top-2.5 z-10 flex size-10 items-center justify-center rounded-full bg-slate-900 text-white shadow-md ring-2 ring-white hover:bg-slate-700"
          >
            <X size={18} aria-hidden />
          </button>
          {entrada.imagen ? (
            <button
              type="button"
              onClick={seguir}
              aria-label={entrada.boton?.texto || entrada.titulo || "Ver más"}
              className="block min-h-0 flex-1 overflow-hidden"
            >
              <img
                src={imagenDeDiseno(slug, entrada.imagen)}
                alt={entrada.titulo}
                className="max-h-[66dvh] w-full object-contain"
              />
            </button>
          ) : null}
          {entrada.titulo || entrada.texto || entrada.boton ? (
            <div
              className={`flex shrink-0 flex-col items-center gap-3 px-6 text-center ${
                entrada.imagen
                  ? "py-4"
                  : "bg-gradient-to-br from-degrade-1 via-degrade-2 to-degrade-3 py-12 text-white"
              }`}
            >
              {entrada.titulo ? (
                <h2 className="titulo-diseno text-2xl font-bold leading-tight md:text-3xl">
                  {entrada.titulo}
                </h2>
              ) : null}
              {entrada.texto ? (
                <p className="whitespace-pre-line text-[15px] leading-relaxed">
                  {entrada.texto}
                </p>
              ) : null}
              {entrada.boton ? (
                <button
                  type="button"
                  onClick={seguir}
                  className={`inline-flex h-11 items-center rounded-full px-6 text-sm font-semibold ${
                    entrada.imagen
                      ? "bg-teal-700 text-white hover:bg-teal-800"
                      : "bg-white text-teal-800 hover:bg-teal-50"
                  }`}
                >
                  {entrada.boton.texto}
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
      {ventana}
    </>
  );
}
