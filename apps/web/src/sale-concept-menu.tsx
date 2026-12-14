import { useEffect, useRef, useState } from "react";
import { Ellipsis, Gift, ReceiptText } from "lucide-react";

export function SaleConceptMenu({
  disabled,
  onAdd,
  onPrize,
}: {
  disabled: boolean;
  /** Sin permiso de conceptos manuales (SISTEMA-152), no está. */
  onAdd?: () => void;
  /** Canjear un premio de los juegos (SISTEMA-132); sin el módulo, no está. */
  onPrize?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const action = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    action.current?.focus();
    const outside = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !container.current?.contains(event.target)
      )
        setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return (
    <div
      ref={container}
      className="relative"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={trigger}
        type="button"
        disabled={disabled}
        aria-label="Más opciones para cargar la venta"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-teal-50 hover:text-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 disabled:opacity-50"
      >
        <Ellipsis size={20} />
      </button>
      {open && (
        <div className="absolute right-0 top-10 z-30 w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
          {onAdd && (
            <button
              ref={action}
              type="button"
              disabled={disabled}
              onClick={() => {
                setOpen(false);
                onAdd();
              }}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm text-teal-800 hover:bg-teal-50"
            >
              <ReceiptText size={16} />
              Agregar concepto
            </button>
          )}
          {onPrize ? (
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                setOpen(false);
                onPrize();
              }}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm text-teal-800 hover:bg-teal-50"
            >
              <Gift size={16} />
              Canjear premio
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
}
