import type { ReactElement, ReactNode } from "react";

// Los campos chicos de precio, costo y porcentaje de la ficha del producto.

const campo =
  "mt-1 h-10 w-full rounded-md border border-slate-300 px-3 text-sm font-normal text-slate-800 placeholder:text-slate-400 disabled:bg-slate-50 disabled:text-slate-600";

/** Etiqueta arriba, la caja y una ayuda chica debajo, como "Precio de venta". */
export function Campo({
  titulo,
  ayuda,
  children,
}: {
  titulo: string;
  ayuda?: ReactNode;
  children: ReactNode;
}): ReactElement {
  return (
    <div className="min-w-0 text-xs font-semibold text-slate-600">
      <span className="block">{titulo}</span>
      {children}
      {ayuda && (
        <span className="mt-1 block text-[11px] font-normal text-slate-500">
          {ayuda}
        </span>
      )}
    </div>
  );
}

export function Numero({
  titulo,
  value,
  onChange,
  onBlur,
  disabled = false,
  porcentaje = false,
  placeholder,
  requerido = false,
}: {
  titulo: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  disabled?: boolean;
  /** "%" al final; si no, "$" adelante. */
  porcentaje?: boolean;
  placeholder?: string;
  requerido?: boolean;
}): ReactElement {
  return (
    <span className="relative block">
      {!porcentaje && (
        <span
          aria-hidden
          className="pointer-events-none absolute left-3 top-1/2 mt-0.5 -translate-y-1/2 text-sm font-medium text-slate-500"
        >
          $
        </span>
      )}
      <input
        type="number"
        step="any"
        inputMode="decimal"
        aria-label={titulo}
        disabled={disabled}
        required={requerido}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        className={`${campo} ${porcentaje ? "pr-8" : "pl-7"}`}
      />
      {porcentaje && (
        <span
          aria-hidden
          className="pointer-events-none absolute right-3 top-1/2 mt-0.5 -translate-y-1/2 text-sm font-medium text-slate-500"
        >
          %
        </span>
      )}
    </span>
  );
}
