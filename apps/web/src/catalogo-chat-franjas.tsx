import { Plus, X } from "lucide-react";

import { SelectorHora } from "./selector-hora";

type Franja = { from: string; to: string };

/**
 * Las franjas de un día del horario del chat (DRO-39): una, o mañana y tarde.
 * La comparten el horario semanal y los días especiales.
 */
export function FranjasDelDia({
  nombre,
  franjas,
  onCambiar,
}: {
  /** Para las etiquetas: "Lunes", "Jue 24 dic". */
  nombre: string;
  franjas: Franja[];
  onCambiar: (franjas: Franja[]) => void;
}) {
  const cambiar = (i: number, cambio: Partial<Franja>) =>
    onCambiar(franjas.map((f, j) => (j === i ? { ...f, ...cambio } : f)));
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      {franjas.map((franja, i) => (
        <div key={i} className="flex items-center gap-1.5">
          {i === 1 ? (
            <span className="mr-1 text-xs text-slate-400" aria-hidden>
              y
            </span>
          ) : null}
          <SelectorHora
            etiqueta={`${nombre}, desde (turno ${i + 1})`}
            valor={franja.from}
            onCambiar={(from) => cambiar(i, { from })}
          />
          <span className="text-xs text-slate-400" aria-hidden>
            a
          </span>
          <SelectorHora
            etiqueta={`${nombre}, hasta (turno ${i + 1})`}
            valor={franja.to}
            onCambiar={(to) => cambiar(i, { to })}
          />
          {i === 1 ? (
            <button
              type="button"
              aria-label={`Quitar el turno tarde del ${nombre.toLowerCase()}`}
              onClick={() => onCambiar(franjas.slice(0, 1))}
              className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
            >
              <X size={15} aria-hidden />
            </button>
          ) : null}
        </div>
      ))}
      {franjas.length === 1 ? (
        <button
          type="button"
          aria-label={`Agregar turno tarde al ${nombre.toLowerCase()}`}
          onClick={() =>
            onCambiar([
              { from: franjas[0]!.from, to: "12:00" },
              { from: "16:00", to: "20:00" },
            ])
          }
          className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-teal-700 hover:bg-teal-50"
        >
          {/* La letra va en el span: `button { font: inherit }` le gana a las clases. */}
          <Plus size={13} aria-hidden />
          <span className="text-xs font-semibold">Turno tarde</span>
        </button>
      ) : null}
    </div>
  );
}
