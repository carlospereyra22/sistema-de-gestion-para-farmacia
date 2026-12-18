import { useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";

import { PayableDialog } from "./supplier-payables/dialog";

/** Tarjeta blanca de las fichas, con su ícono y algo a la derecha. */
export function Tarjeta({
  titulo,
  icono,
  accion,
  children,
}: {
  titulo: string;
  icono: ReactNode;
  accion?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-base font-semibold text-slate-800">
          <span aria-hidden className="text-teal-600">
            {icono}
          </span>
          {titulo}
        </h3>
        {accion}
      </div>
      {children}
    </section>
  );
}

/** Cuántos renglones se ven en la tarjeta; el resto, en "Ver más". */
export const RENGLONES_A_LA_VISTA = 5;

/**
 * Tarjeta de una ficha con los primeros renglones y, si hay más, el botón
 * "Ver más" arriba a la derecha, que abre la lista completa (SISTEMA-164).
 */
export function TarjetaConMas<T>({
  titulo,
  tituloCompleto,
  icono,
  accion,
  items,
  claseLista,
  clave,
  renglon,
}: {
  titulo: string;
  /** Título de la ventana con la lista completa. */
  tituloCompleto: string;
  icono: ReactNode;
  /** Un dato al lado del botón: "8 abiertas". */
  accion?: ReactNode;
  items: readonly T[];
  claseLista: string;
  clave: (item: T) => string;
  /** `cerrar` cierra la ventana antes de ir a otra pantalla. */
  renglon: (item: T, cerrar: () => void) => ReactNode;
}) {
  const [abierta, setAbierta] = useState(false);
  const cerrar = () => setAbierta(false);
  const lista = (visibles: readonly T[]) => (
    <ul className={claseLista}>
      {visibles.map((item) => (
        <li key={clave(item)}>{renglon(item, cerrar)}</li>
      ))}
    </ul>
  );
  return (
    <Tarjeta
      titulo={titulo}
      icono={icono}
      accion={
        <div className="flex shrink-0 items-center gap-2">
          {accion}
          {items.length > RENGLONES_A_LA_VISTA ? (
            <button
              type="button"
              aria-label={`Ver más: ${titulo}`}
              aria-haspopup="dialog"
              onClick={() => setAbierta(true)}
              className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-lg border border-marca-908 bg-marca-970 pl-2.5 pr-1.5 text-marca-535 transition-colors hover:border-teal-300 hover:bg-white focus-visible:outline-2 focus-visible:outline-teal-600"
            >
              {/* En un span: "font: inherit" de los botones pisaría el tamaño. */}
              <span className="text-xs font-semibold">Ver más</span>
              <ChevronRight size={14} aria-hidden />
            </button>
          ) : null}
        </div>
      }
    >
      {lista(items.slice(0, RENGLONES_A_LA_VISTA))}
      {abierta ? (
        <PayableDialog title={tituloCompleto} icono={icono} onClose={cerrar}>
          {lista(items)}
        </PayableDialog>
      ) : null}
    </Tarjeta>
  );
}
