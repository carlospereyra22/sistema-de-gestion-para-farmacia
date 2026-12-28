import type { TipoDeCodigo } from "./lib/etiquetas-internas";

const TIPOS = [
  ["envase", "De barras"],
  ["interno", "Interno"],
] as const;

/** Con qué código sale la etiqueta: el del envase o el propio (SISTEMA-214). */
export function ElegirTipoDeCodigo({
  valor,
  onCambio,
}: {
  valor: TipoDeCodigo;
  onCambio: (tipo: TipoDeCodigo) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Código de la etiqueta"
      className="flex h-10 rounded-lg bg-slate-100 p-1"
    >
      {TIPOS.map(([tipo, texto]) => (
        <button
          key={tipo}
          type="button"
          aria-pressed={valor === tipo}
          onClick={() => onCambio(tipo)}
          className={`flex-1 whitespace-nowrap rounded-md px-1 ${valor === tipo ? "bg-white text-marca-535 shadow-sm" : "text-slate-600"}`}
        >
          <span className="text-sm font-semibold">{texto}</span>
        </button>
      ))}
    </div>
  );
}
