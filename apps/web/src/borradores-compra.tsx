import { useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  FilePenLine,
  X,
} from "lucide-react";
import { Boton } from "./boton";
import { botonTexto } from "./lib/botones";
import {
  importeDelBorrador,
  textoDelVencimiento,
  type BorradorCompra,
} from "./lib/borradores-compra";

/** Los que se ven sin abrir la lista: el resto, con "Ver todos". */
const VISIBLES = 3;

const money = (n: number) =>
  (n / 100).toLocaleString("es-AR", { style: "currency", currency: "ARS" });
const fechaYHora = (iso: string) =>
  new Date(iso).toLocaleString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

/**
 * Compras a medio armar que el usuario guardó (SISTEMA-137). Cada una se sigue
 * con "Continuar" o se descarta; vencen a los 7 días sin tocarlas.
 */
export function BorradoresCompra({
  borradores,
  ocupado,
  ahora,
  onContinuar,
  onDescartar,
}: {
  borradores: readonly BorradorCompra[];
  ocupado: boolean;
  /** Para los tests; por defecto, la hora de la PC. */
  ahora?: Date;
  onContinuar: (borrador: BorradorCompra) => void;
  onDescartar: (borrador: BorradorCompra) => void;
}) {
  const [todos, setTodos] = useState(false);
  if (!borradores.length) return null;
  const ocultos = borradores.length - VISIBLES;
  return (
    <section
      aria-label="Borradores de compra"
      className="mb-3 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
    >
      <header className="flex items-center gap-3 border-b border-slate-200 px-4 py-3">
        <span className="grid size-8 place-items-center rounded-lg bg-marca-970 text-marca-535">
          <FilePenLine size={16} aria-hidden />
        </span>
        <span>
          <span className="block text-sm font-semibold text-slate-800">
            Borradores ({borradores.length})
          </span>
          <span className="block text-[11px] text-slate-500">
            Compras guardadas para seguir después. Se borran solas a los 7 días
            sin modificarlas.
          </span>
        </span>
        {ocultos > 0 && (
          <button
            type="button"
            className={`${botonTexto} ml-auto`}
            aria-expanded={todos}
            onClick={() => setTodos((v) => !v)}
          >
            {todos ? (
              <>
                <ChevronUp size={13} aria-hidden /> Ver menos
              </>
            ) : (
              <>
                <ChevronDown size={13} aria-hidden /> Ver todos (
                {borradores.length})
              </>
            )}
          </button>
        )}
      </header>
      <ul
        className={`divide-y divide-slate-100 ${todos ? "max-h-72 overflow-y-auto" : ""}`}
      >
        {(todos ? borradores : borradores.slice(0, VISIBLES)).map((b) => {
          const productos = b.content.lines.length;
          const proveedor =
            b.supplierName ?? (b.supplierId ? "Proveedor sin enviar" : "");
          return (
            <li
              key={b.id}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-slate-800">
                  {proveedor || "Sin proveedor"}
                  {b.content.reference.trim() && (
                    <span className="font-normal text-slate-500">
                      {" · "}
                      {b.content.reference}
                    </span>
                  )}
                </p>
                <p className="text-xs text-slate-500 tabular-nums">
                  {productos === 1 ? "1 producto" : `${productos} productos`}
                  {" · "}
                  {money(importeDelBorrador(b))}
                  {" · Modificado "}
                  {fechaYHora(b.updatedAt)}
                  {" · "}
                  <span className="text-amber-700">
                    {textoDelVencimiento(b.expiresAt, ahora)}
                  </span>
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className={botonTexto}
                  disabled={ocupado}
                  aria-label={`Descartar borrador de ${proveedor || "compra sin proveedor"}`}
                  onClick={() => onDescartar(b)}
                >
                  <X size={13} aria-hidden /> Descartar
                </button>
                <Boton
                  variante="suave"
                  disabled={ocupado}
                  icono={<ArrowRight size={15} />}
                  aria-label={`Continuar borrador de ${proveedor || "compra sin proveedor"}`}
                  onClick={() => onContinuar(b)}
                >
                  Continuar
                </Boton>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
