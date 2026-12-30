import type { ReactNode } from "react";

/**
 * Una opción que se prende y se apaga: ícono, texto e interruptor a la derecha
 * (SISTEMA-208, pedido del usuario en lugar de los cuadraditos). Se toca toda la
 * fila; con el teclado se marca sólo la llave, porque un marco alrededor de la
 * fila se salía de la cajita que la contiene. Varias juntas van en un contenedor con `divide-y divide-slate-100`.
 */
export function FilaConLlave({
  icono,
  texto,
  valor,
  onCambio,
}: {
  icono: ReactNode;
  texto: string;
  valor: boolean;
  onCambio: (valor: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={valor}
      aria-label={texto}
      onClick={() => onCambio(!valor)}
      className="group flex min-h-11 w-full min-w-0 items-center gap-2 py-2 sm:gap-3 text-left outline-none"
    >
      <span
        aria-hidden
        className={`grid size-7 shrink-0 place-items-center transition-colors ${valor ? "text-teal-700" : "text-slate-400"}`}
      >
        {icono}
      </span>
      <span className="min-w-0 flex-1 text-sm font-medium text-slate-700">
        {texto}
      </span>
      <span
        aria-hidden
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-teal-600 ${valor ? "bg-teal-600" : "bg-slate-300 group-hover:bg-slate-400"}`}
      >
        <span
          className={`absolute left-0.5 top-0.5 size-5 rounded-full bg-blanco shadow-sm transition-transform ${valor ? "translate-x-5" : ""}`}
        />
      </span>
    </button>
  );
}
