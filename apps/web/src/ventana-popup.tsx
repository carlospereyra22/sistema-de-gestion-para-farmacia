import { useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

const ANCHOS = {
  "640px": "w-[min(640px,calc(100vw-2rem))]",
  "820px": "w-[min(820px,calc(100vw-2rem))]",
  "960px": "w-[min(960px,calc(100vw-2rem))]",
  // Listas anchas (el detalle de los reportes, SISTEMA-137).
  "1280px": "w-[min(1280px,calc(100vw-2rem))]",
  "1480px": "w-[min(1480px,calc(100vw-2rem))]",
};

/**
 * Ventana (popup) del sistema con el diseño del editor de Clientes
 * (customer-editor.tsx): centrada, encabezado con ícono en recuadro, título y
 * subtítulo, cuerpo con secciones en tarjetas y pie fijo con las acciones.
 * La usan la Vitrina del catálogo online (SISTEMA-124) y el detalle de los
 * reportes (SISTEMA-137).
 */
export function VentanaPopup({
  titulo,
  subtitulo,
  icono,
  ancho = "820px",
  ocupado = false,
  desenfocado = false,
  onCerrar,
  pie,
  children,
}: {
  titulo: string;
  subtitulo?: string;
  icono: ReactNode;
  ancho?: keyof typeof ANCHOS;
  ocupado?: boolean;
  /** Fondo borroso, como el del cobro de Ventas: al reemplazarlo no cambia. */
  desenfocado?: boolean;
  onCerrar: () => void;
  pie: ReactNode;
  children: ReactNode;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const tituloId = useId();
  useEffect(() => {
    const elemento = dialogo.current;
    const anterior = document.activeElement;
    elemento?.showModal();
    return () => {
      elemento?.close();
      if (anterior instanceof HTMLElement && anterior.isConnected)
        anterior.focus();
    };
  }, []);
  return createPortal(
    <dialog
      ref={dialogo}
      aria-labelledby={tituloId}
      onCancel={(event) => {
        event.preventDefault();
        if (!ocupado) onCerrar();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") event.stopPropagation();
      }}
      className={`m-auto ${ANCHOS[ancho]} overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-800 shadow-xl outline-none backdrop:bg-velo/35 ${desenfocado ? "backdrop:backdrop-blur-sm" : ""}`}
    >
      <div className="flex max-h-[calc(90dvh-2px)] flex-col">
        <header className="flex shrink-0 items-center gap-3 border-b border-slate-100 px-5 py-4">
          <span className="grid size-10 place-items-center rounded-xl bg-teal-50 text-teal-700">
            {icono}
          </span>
          <div>
            <h2 id={tituloId} className="text-lg font-semibold">
              {titulo}
            </h2>
            {subtitulo ? (
              <p className="mt-0.5 text-sm text-slate-500">{subtitulo}</p>
            ) : null}
          </div>
          <button
            type="button"
            aria-label="Cerrar ventana"
            disabled={ocupado}
            onClick={onCerrar}
            className="ml-auto rounded-lg p-2 text-slate-400 hover:bg-slate-50 disabled:opacity-50"
          >
            <X size={19} />
          </button>
        </header>
        <div
          data-product-editor-body
          className="min-h-0 space-y-4 overflow-y-auto p-5"
        >
          {children}
        </div>
        <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-slate-100 bg-white px-5 py-4">
          {pie}
        </footer>
      </div>
    </dialog>,
    document.body,
  );
}

/** Sección de la ventana: tarjeta con borde, título con ícono y acción opcional. */
export function SeccionVentana({
  titulo,
  icono,
  accion,
  children,
}: {
  titulo: string;
  icono: ReactNode;
  accion?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-slate-200 p-4">
      <div className="mb-3 flex min-h-10 items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-base font-semibold">
          <span className="text-teal-700">{icono}</span>
          {titulo}
        </h3>
        {accion}
      </div>
      {children}
    </section>
  );
}
