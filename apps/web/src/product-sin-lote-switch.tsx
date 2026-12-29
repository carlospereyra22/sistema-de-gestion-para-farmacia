function Interruptor({
  label,
  title,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  title: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label
      title={title}
      className="flex h-7 cursor-pointer items-center gap-2 text-sm text-slate-700 has-[:disabled]:cursor-default has-[:disabled]:opacity-60"
    >
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        className="peer sr-only"
        onChange={(event) => onChange(event.target.checked)}
      />
      <span
        aria-hidden
        className="relative h-5 w-9 shrink-0 rounded-full bg-slate-300 transition before:absolute before:left-0.5 before:top-0.5 before:size-4 before:rounded-full before:bg-blanco before:shadow-sm before:transition-transform peer-checked:bg-marca-535 peer-checked:before:translate-x-4 peer-focus-visible:ring-2 peer-focus-visible:ring-teal-500 peer-focus-visible:ring-offset-2"
      />
      <span className="whitespace-nowrap">{label}</span>
    </label>
  );
}

/**
 * Switches "Sin lote" y "Sin vencimiento" del formulario de producto
 * (SISTEMA-183), uno abajo del otro a la derecha de Marca. Son independientes
 * y sólo se muestran si no es medicamento.
 */
export function ProductSinLoteSwitches({
  sinLote,
  sinVencimiento,
  disabled,
  onSinLote,
  onSinVencimiento,
}: {
  sinLote: boolean;
  sinVencimiento: boolean;
  disabled?: boolean;
  onSinLote: (valor: boolean) => void;
  onSinVencimiento: (valor: boolean) => void;
}) {
  return (
    <div className="mt-3 flex min-w-0 flex-col justify-end gap-1">
      <Interruptor
        label="Sin lote"
        title="Al recibir mercadería no se pide el número de lote."
        checked={sinLote}
        disabled={disabled}
        onChange={onSinLote}
      />
      <Interruptor
        label="Sin vencimiento"
        title="Al recibir mercadería no se pide la fecha de vencimiento."
        checked={sinVencimiento}
        disabled={disabled}
        onChange={onSinVencimiento}
      />
    </div>
  );
}
