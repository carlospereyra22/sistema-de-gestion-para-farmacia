import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FileText, Printer, X } from "lucide-react";
import { Boton } from "./boton";
import { printA4Frame } from "./lib/a4-print";

/** Alto de una hoja A4 a 96 ppp y separación entre hojas del documento. */
const ALTO_HOJA = 1123;
const ENTRE_HOJAS = 24;
/** La misma hoja acostada. */
const ALTO_APAISADA = 794;

/**
 * Hoja A4 en tamaño real, con impresión o "Guardar como PDF" del navegador.
 * Desde SISTEMA-124 la hoja no tiene barras propias: el marco toma el alto de las
 * hojas y sólo se desplaza la ventana (antes quedaban dos barras, pedido del
 * usuario). El encabezado sigue el diseño de las demás ventanas.
 */
export function A4PreviewDialog({
  title,
  html,
  autoPrint = false,
  closeAfterAutoPrint = false,
  apaisada = false,
  onClose,
}: {
  title: string;
  html: string;
  // Desde Ventas: abre el diálogo de impresión apenas la hoja está lista.
  autoPrint?: boolean;
  /**
   * Con autoPrint: al cerrar el diálogo de impresión se cierra también la
   * vista previa (hoja de preparación, SISTEMA-124: se imprime de una).
   */
  closeAfterAutoPrint?: boolean;
  /** Hoja acostada, para tablas anchas (libro recetario, SISTEMA-206). */
  apaisada?: boolean;
  onClose: () => void;
}) {
  const altoDeHoja = apaisada ? ALTO_APAISADA : ALTO_HOJA;
  const dialog = useRef<HTMLDialogElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const autoPrinted = useRef(false);
  const [ready, setReady] = useState(false);
  const [alto, setAlto] = useState(altoDeHoja);
  // Hojas A4 que ocupa al imprimir (SISTEMA-124): un remito largo usa más de una.
  const [hojasA4, setHojasA4] = useState(1);
  const [message, setMessage] = useState("");
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  useEffect(() => {
    if (!autoPrint || !ready || autoPrinted.current) return;
    autoPrinted.current = true;
    void print().then((impreso) => {
      if (impreso && closeAfterAutoPrint) onClose();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- una sola vez, al estar lista
  }, [autoPrint, ready]);
  /** true si se abrió el diálogo de impresión del navegador. */
  const print = async () => {
    if (!frame.current) return false;
    setMessage("");
    try {
      await printA4Frame(frame.current);
      return true;
    } catch (cause) {
      setMessage(
        cause instanceof Error
          ? cause.message
          : "No se pudo abrir la impresión.",
      );
      return false;
    }
  };
  const medir = () => {
    const documento = frame.current?.contentDocument;
    // ".hoja": el diseño único de documentos (SISTEMA-124); ".sheet": el anterior.
    const hojas = [
      ...(documento?.querySelectorAll<HTMLElement>(".sheet, .hoja") ?? []),
    ];
    setHojasA4(
      hojas.reduce(
        (suma, hoja) =>
          suma + Math.max(1, Math.ceil((hoja.offsetHeight - 4) / altoDeHoja)),
        0,
      ) || 1,
    );
    const total = hojas.length
      ? hojas.reduce(
          (suma, hoja, i) =>
            suma + hoja.offsetHeight + (i < hojas.length - 1 ? ENTRE_HOJAS : 0),
          0,
        )
      : (documento?.documentElement.scrollHeight ?? altoDeHoja);
    setAlto(Math.max(altoDeHoja, total));
  };
  const content = (
    <dialog
      ref={dialog}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // El portal sigue el árbol de React: Esc no debe llegar a la ventana de atrás.
      onKeyDown={(event) => {
        if (event.key === "Escape") event.stopPropagation();
      }}
      className={`m-auto h-[95dvh] ${apaisada ? "w-[min(96vw,1210px)]" : "w-[min(96vw,880px)]"} max-w-none overflow-hidden rounded-2xl border border-slate-200 p-0 shadow-xl backdrop:bg-velo/40`}
    >
      <div className="flex h-full flex-col">
        <header className="flex shrink-0 flex-wrap items-center gap-3 border-b border-slate-100 bg-white px-5 py-3">
          <span className="grid size-10 place-items-center rounded-xl bg-teal-50 text-teal-700">
            <FileText size={20} aria-hidden />
          </span>
          <div className="min-w-0 flex-1 basis-40">
            <h2 className="truncate text-lg font-semibold text-slate-800">
              {title}
            </h2>
            <p className="text-xs text-slate-500">
              {hojasA4 > 1 ? (
                <strong className="font-semibold text-amber-700">
                  {hojasA4} hojas A4 al imprimir
                </strong>
              ) : (
                "Hoja A4"
              )}{" "}
              · En el diálogo elegí tu impresora o «Guardar como PDF».
            </p>
          </div>
          <Boton
            variante="primario"
            icono={<Printer size={15} />}
            disabled={!ready}
            onClick={() => void print()}
          >
            Imprimir o guardar PDF
          </Boton>
          <button
            type="button"
            aria-label="Cerrar"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-50"
          >
            <X size={19} />
          </button>
        </header>
        {message && (
          <p
            role="alert"
            className="bg-rose-50 px-5 py-2 text-sm text-rose-800"
          >
            {message}
          </p>
        )}
        <div
          className={`min-h-0 flex-1 overflow-y-auto ${apaisada ? "overflow-x-auto" : "overflow-x-hidden"} bg-niebla-973 p-4`}
        >
          {/* Sin scripts: sólo mismo origen (para imprimir) y diálogos del navegador. */}
          <iframe
            ref={frame}
            title={title}
            sandbox="allow-same-origin allow-modals"
            srcDoc={html}
            scrolling="no"
            onLoad={() => {
              medir();
              setReady(true);
            }}
            style={{ height: alto }}
            className={`mx-auto block ${apaisada ? "w-[1123px]" : "w-[794px]"} max-w-none overflow-hidden border-0 bg-white shadow`}
          />
        </div>
      </div>
    </dialog>
  );
  return typeof document === "undefined"
    ? content
    : createPortal(content, document.body);
}
