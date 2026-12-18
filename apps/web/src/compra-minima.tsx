import { MoneyInput } from "./money-input";
import { ProductFilterSelect } from "./product-filter-select";

/**
 * Si el proveedor pide una compra mínima y de cuánto es (SISTEMA-164).
 * `importe` es null si no tiene y, si tiene, lo escrito en el campo.
 */
export function CompraMinimaCampos({
  importe,
  onChange,
}: {
  importe: string | null;
  onChange: (importe: string | null) => void;
}) {
  return (
    <section aria-label="Compra mínima" className="grid content-start gap-4">
      <div className="text-sm text-slate-500">
        <p className="mb-1">Compra mínima</p>
        <ProductFilterSelect
          compact
          label="Compra mínima"
          icon={null}
          options={[
            { value: "no", label: "No tiene" },
            { value: "si", label: "Tiene compra mínima" },
          ]}
          value={importe === null ? "no" : "si"}
          onChange={(elegido) =>
            onChange(elegido === "si" ? (importe ?? "") : null)
          }
        />
      </div>
      {importe !== null ? (
        <MoneyInput
          label="Importe mínimo por compra"
          labelClassName="block text-sm text-slate-500"
          value={importe}
          onChange={onChange}
        />
      ) : null}
    </section>
  );
}
