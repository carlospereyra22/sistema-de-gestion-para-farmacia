import type { ReactElement } from "react";

/** Campo con su nombre arriba: Productos, Inventario y el historial de Ventas. */
export function Input({
  disabled = false,
  label,
  value,
  onChange,
  type = "text",
  required = true,
  allowNegative = false,
  placeholder,
  className,
  labelClassName,
  inputRef,
  prefix,
}: {
  label: string;
  /** Signo delante del valor, ej. "$" en importes (SISTEMA-103). */
  prefix?: string;
  disabled?: boolean;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  required?: boolean;
  allowNegative?: boolean;
  placeholder?: string;
  className?: string;
  labelClassName?: string;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}): ReactElement {
  return (
    <label
      className={
        labelClassName
          ? `block text-sm ${labelClassName}`
          : "mt-4 block text-sm"
      }
    >
      {label}
      <span className="relative block">
        {prefix && (
          <span
            aria-hidden
            className="pointer-events-none absolute left-3 top-1/2 mt-0.5 -translate-y-1/2 text-sm font-medium text-slate-500"
          >
            {prefix}
          </span>
        )}
        <input
          ref={inputRef}
          disabled={disabled}
          required={required}
          type={type}
          min={type === "number" && !allowNegative ? 0 : undefined}
          step={type === "number" ? "any" : undefined}
          placeholder={placeholder}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={`mt-1 h-10 w-full border px-3 ${prefix ? "!pl-7" : ""} ${className ?? ""}`}
        />
      </span>
    </label>
  );
}
