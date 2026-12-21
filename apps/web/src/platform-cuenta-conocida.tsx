import { CircleAlert } from "lucide-react";
import type { PlatformCuenta } from "./lib/platform-api";

/**
 * El correo ya tiene cuenta (SISTEMA-178): se ofrece sumarle la empresa en vez
 * de crear otra. Con la cuenta sola entra a todas y cambia desde su menú.
 */
export function CuentaConocida({
  cuenta,
  usar,
  onUsar,
}: {
  cuenta: PlatformCuenta;
  usar: boolean;
  onUsar: (usar: boolean) => void;
}) {
  if (!cuenta.existe) return null;
  if (!cuenta.sePuedeUsar)
    return (
      <p className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
        <CircleAlert size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
        Esa cuenta no se puede usar en una empresa. Usá otro correo.
      </p>
    );
  const empresas = cuenta.empresas.map(({ name }) => name).join(", ");
  return (
    <label className="mt-3 flex cursor-pointer items-start gap-3 rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm text-slate-700">
      <input
        type="checkbox"
        checked={usar}
        onChange={(event) => onUsar(event.target.checked)}
        className="mt-0.5 size-4 shrink-0 accent-teal-700"
      />
      <span>
        <span className="block font-semibold text-slate-900">
          {cuenta.nombre ?? "Esta persona"} ya tiene cuenta
          {empresas ? ` en ${empresas}` : ""}
        </span>
        Sumarle esta empresa: entra con su clave de siempre y cambia de una a
        otra desde su menú. Los datos de cada empresa quedan separados.
      </span>
    </label>
  );
}
