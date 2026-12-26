import {
  Baby,
  Check,
  Glasses,
  PawPrint,
  Pill,
  ShoppingBag,
  type LucideIcon,
} from "lucide-react";
import { RUBROS, type Rubro } from "@gestion/contracts";
import { modulosDelRubro, TEXTO_DEL_MODULO } from "./lib/platform-rubro";

const ICONO_DEL_RUBRO: Record<Rubro, LucideIcon> = {
  FARMACIA: Pill,
  PANALERA: Baby,
  VETERINARIA: PawPrint,
  OPTICA: Glasses,
  COMERCIO: ShoppingBag,
};

/** El ícono del tipo de negocio, para mostrar una empresa. */
export function IconoDelRubro({
  rubro = "FARMACIA",
  size = 18,
}: {
  rubro?: Rubro;
  size?: number;
}) {
  const Icono = ICONO_DEL_RUBRO[rubro];
  return <Icono size={size} aria-hidden="true" />;
}

/** Tarjetas para elegir el rubro de la empresa nueva. */
export function ElegirRubro({
  valor,
  onElegir,
}: {
  valor: Rubro;
  onElegir: (rubro: Rubro) => void;
}) {
  return (
    <div>
      <div
        role="radiogroup"
        aria-label="Rubro"
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"
      >
        {RUBROS.map(({ codigo, nombre, detalle }) => {
          const Icono = ICONO_DEL_RUBRO[codigo];
          const elegido = codigo === valor;
          return (
            <button
              key={codigo}
              type="button"
              role="radio"
              aria-checked={elegido}
              onClick={() => onElegir(codigo)}
              className={`flex h-full flex-col rounded-2xl border p-4 text-left transition-colors ${
                elegido
                  ? "border-teal-600 bg-marca-970 ring-2 ring-teal-600/20"
                  : "border-slate-200 bg-white hover:border-marca-908"
              }`}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="grid size-9 place-items-center rounded-lg bg-marca-970 text-marca-535">
                  <Icono size={18} aria-hidden="true" />
                </span>
                {elegido && (
                  <span className="grid size-6 place-items-center rounded-full bg-teal-700 text-white">
                    <Check size={14} aria-hidden="true" />
                  </span>
                )}
              </span>
              <span className="mt-3 text-sm font-semibold text-slate-900">
                {nombre}
              </span>
              <span className="mt-0.5 text-xs leading-5 text-slate-500">
                {detalle}
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-xs leading-5 text-slate-500">
        Arranca con:{" "}
        {modulosDelRubro(valor)
          .map((modulo) => TEXTO_DEL_MODULO[modulo].nombre)
          .join(", ")}
        . Después podés prender o apagar cada uno desde su ficha.
      </p>
    </div>
  );
}
