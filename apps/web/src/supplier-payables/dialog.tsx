import { useEffect, useId, useRef, type ReactNode } from "react";
import { FileText, X } from "lucide-react";
import {
  TAPADA,
  TaparDetalle,
  useVentanaQueSeTapa,
} from "../lib/tapar-detalle";
export const field =
  "h-10 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-50 disabled:bg-slate-50";
export const secondary =
  "inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-teal-700 hover:bg-teal-50 disabled:opacity-50";
export const primary =
  "inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50";
export const moneyLabel =
  "text-sm text-slate-500 [&_input]:font-semibold [&_input]:text-teal-800";
export function PayableDialog({
  title,
  onClose,
  children,
  confirmation,
  confirmationLabel = "Confirmar salida",
  amplio = false,
  grande = false,
  icono,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  confirmation?: ReactNode;
  confirmationLabel?: string;
  /** Más ancho, para el detalle de la deuda con sus productos (SISTEMA-163). */
  amplio?: boolean;
  /** Del tamaño de los diálogos de compras: 1680 px y casi toda la altura. */
  grande?: boolean;
  /** Ícono del título; por defecto, el de un documento. */
  icono?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    titleId = useId();
  // Una sola ventana a la vista: la que se abre desde ésta la tapa.
  const { tapada, tapar } = useVentanaQueSeTapa(ref);
  useEffect(() => {
    const dialog = ref.current;
    return () => dialog?.close();
  }, []);
  return (
    <TaparDetalle.Provider value={tapar}>
      <dialog
        ref={ref}
        tabIndex={-1}
        data-product-editor-body
        aria-labelledby={confirmation ? undefined : titleId}
        aria-label={confirmation ? confirmationLabel : undefined}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            onClose();
          }
        }}
        onCancel={(e) => {
          // El Esc de la que se abrió desde ésta llega hasta acá.
          if (e.target !== e.currentTarget) return;
          e.preventDefault();
          onClose();
        }}
        className={`m-auto ${confirmation ? "w-[min(440px,calc(100vw-2rem))]" : grande ? "w-[min(1680px,calc(100vw-2rem))]" : amplio ? "w-[min(1080px,calc(100vw-2rem))]" : "w-[min(760px,calc(100vw-2rem))]"} ${grande ? "max-h-[92dvh]" : "max-h-[90dvh]"} overflow-auto rounded-2xl border border-slate-200 bg-white p-5 text-slate-800 shadow-2xl outline-none ${tapada ? TAPADA : "backdrop:bg-velo/35"}`}
      >
        {confirmation}
        <div hidden={Boolean(confirmation)}>
          <header className="mb-5 flex items-center justify-between gap-3">
            <h2 id={titleId} className="flex items-center gap-2 font-semibold">
              <span className="rounded-xl bg-teal-50 p-2 text-teal-700">
                {icono ?? <FileText size={20} />}
              </span>
              {title}
            </h2>
            <button
              type="button"
              aria-label="Cerrar ventana"
              onClick={onClose}
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-50"
            >
              <X size={18} />
            </button>
          </header>
          {children}
        </div>
      </dialog>
    </TaparDetalle.Provider>
  );
}
