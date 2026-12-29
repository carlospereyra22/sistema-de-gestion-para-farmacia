type SaleStockSwitchProps = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  /** Texto visible más corto (ej. "Gen."); el nombre completo queda en aria-label y title. */
  shortLabel?: string;
  /**
   * Texto en la fila de filtros angosta (SISTEMA-137, container `filtros` de
   * Ventas): "Stock" en vez de "Con stock", para que la fila no baje de
   * renglón en monitores de 19".
   */
  compactLabel?: string;
};

// Interruptor tipo switch para filtrar el catálogo de ventas (stock, genéricos).
export function SaleStockSwitch({
  checked,
  onChange,
  label = "Con stock",
  shortLabel,
  compactLabel,
}: SaleStockSwitchProps) {
  const visible = shortLabel ?? label;
  const angosto = compactLabel ?? visible;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={shortLabel || compactLabel ? label : undefined}
      onClick={() => onChange(!checked)}
      className={`group inline-flex h-10 shrink-0 items-center gap-2.5 whitespace-nowrap rounded-full border px-3 @max-[38rem]/filtros:gap-1.5 @max-[38rem]/filtros:px-2.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 ${
        checked
          ? "border-teal-200 bg-teal-50 text-teal-900"
          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
      }`}
    >
      <span
        aria-hidden
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors @max-[38rem]/filtros:w-7 ${
          checked ? "bg-teal-600" : "bg-slate-300 group-hover:bg-slate-400"
        }`}
      >
        <span
          className={`absolute left-0.5 h-4 w-4 rounded-full bg-blanco shadow-sm transition-transform ${
            checked
              ? "translate-x-4 @max-[38rem]/filtros:translate-x-2"
              : "translate-x-0"
          }`}
        />
      </span>
      {angosto === visible ? (
        visible
      ) : (
        <>
          <span className="@max-[38rem]/filtros:hidden">{visible}</span>
          <span className="hidden @max-[38rem]/filtros:inline">{angosto}</span>
        </>
      )}
    </button>
  );
}
