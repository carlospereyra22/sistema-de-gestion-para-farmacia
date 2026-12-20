import { ChevronDown, MapPin, Store, Truck, X } from "lucide-react";

import {
  textoDelBoton,
  type EleccionDeEntrega,
  type SucursalPublica,
} from "./lib/sucursal";

/**
 * Botón del encabezado con lo que eligió el cliente (SISTEMA-173): "Retiro en
 * Centro · San Martín 2180", "Envío desde Centro · Junín 2000" o, sin elegir,
 * "¿Cómo lo recibís?". Abre el panel de entrega.
 */
export function BotonEntrega({
  eleccion,
  sucursal,
  onAbrir,
  ancho = false,
}: {
  eleccion: EleccionDeEntrega | null;
  sucursal: SucursalPublica | null;
  onAbrir: () => void;
  /** En el celular: un renglón entero debajo del encabezado. */
  ancho?: boolean;
}) {
  const { arriba, abajo } = textoDelBoton(eleccion, sucursal);
  const Icono =
    eleccion?.entrega === "DELIVERY"
      ? Truck
      : eleccion?.entrega === "PICKUP"
        ? Store
        : MapPin;
  const sinElegir = !sucursal;
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={onAbrir}
      aria-label={`${arriba}: ${abajo}. Cambiar cómo lo recibís`}
      className={`flex min-w-0 items-center gap-2.5 rounded-xl border bg-white px-2.5 text-left transition-colors hover:border-teal-300 ${
        ancho ? "h-12 w-full" : "h-11 max-w-72"
      } ${sinElegir ? "border-amber-300" : "border-slate-200"}`}
    >
      <span
        className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${
          sinElegir ? "bg-amber-50 text-amber-700" : "bg-teal-50 text-teal-700"
        }`}
      >
        <Icono size={17} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[11px] leading-tight text-slate-500">
          {arriba}
        </span>
        <span className="block truncate text-sm font-semibold leading-tight text-slate-800">
          {abajo}
        </span>
      </span>
      <ChevronDown size={16} aria-hidden className="shrink-0 text-slate-400" />
    </button>
  );
}

/** "Te mostramos Centro, la más cercana · Cambiar", unos segundos. */
export function AvisoSucursalCercana({
  nombre,
  onCambiar,
  onCerrar,
}: {
  nombre: string;
  onCambiar: () => void;
  onCerrar: () => void;
}) {
  return (
    <div
      role="status"
      className="fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-slate-900 px-4 py-3 text-sm text-white shadow-xl md:bottom-6"
    >
      <MapPin size={18} aria-hidden className="shrink-0 text-teal-300" />
      <span className="min-w-0 flex-1">
        Te mostramos <strong>{nombre}</strong>, la sucursal más cercana.
      </span>
      <button
        type="button"
        onClick={onCambiar}
        className="shrink-0 rounded-lg px-2 py-1 font-semibold text-teal-300 hover:bg-white/10"
      >
        Cambiar
      </button>
      <button
        type="button"
        aria-label="Cerrar el aviso"
        onClick={onCerrar}
        className="shrink-0 rounded-lg p-1 text-slate-300 hover:bg-white/10"
      >
        <X size={16} aria-hidden />
      </button>
    </div>
  );
}
