/**
 * Switch "Genérico" del formulario de producto (SISTEMA-127). Va entre
 * Categoría y Laboratorio, a la misma altura que esos selectores, y sólo se
 * muestra para medicamentos.
 */
export function ProductGenericSwitch({
  checked,
  disabled,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="mt-3 w-full min-w-0">
      <span className="block text-xs font-semibold text-slate-600">
        Genérico
      </span>
      <label className="mt-1 flex h-10 cursor-pointer items-center gap-2 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-700 has-[:disabled]:cursor-default has-[:disabled]:opacity-60">
        <input
          type="checkbox"
          role="switch"
          aria-label="Es genérico"
          checked={checked}
          disabled={disabled}
          className="peer sr-only"
          onChange={(event) => onChange(event.target.checked)}
        />
        <span
          aria-hidden
          className="relative h-5 w-9 shrink-0 rounded-full bg-slate-300 transition before:absolute before:left-0.5 before:top-0.5 before:size-4 before:rounded-full before:bg-blanco before:shadow-sm before:transition-transform peer-checked:bg-marca-535 peer-checked:before:translate-x-4 peer-focus-visible:ring-2 peer-focus-visible:ring-teal-500 peer-focus-visible:ring-offset-2"
        />
        {/* Ancho fijo: pasar de No a Sí no mueve nada. */}
        <span className="w-6 shrink-0 whitespace-nowrap">
          {checked ? "Sí" : "No"}
        </span>
      </label>
    </div>
  );
}
