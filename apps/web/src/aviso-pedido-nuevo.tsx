import { useEffect, useRef, useState, type ReactNode } from "react";
import { ShoppingCart, X } from "lucide-react";

import { scheduleToastDismiss } from "./lib/toast-auto-dismiss";

/**
 * Aviso chico de pedido nuevo del catálogo (SISTEMA-132, igual que DRO-12 de la droguería): una sola línea abajo a la derecha que
 * se va sola a los pocos segundos (se queda mientras el mouse está encima).
 * El aviso que se queda es el numerito del menú.
 */
export function AvisoPedidoNuevo({
  titulo,
  mensaje,
  onVer,
  onClose,
  icono,
}: {
  titulo: string;
  mensaje: string;
  onVer: () => void;
  onClose: () => void;
  /** Otro ícono (DRO-39: mensaje nuevo del chat); sin él, el carrito. */
  icono?: ReactNode;
}) {
  const cerrar = useRef(onClose);
  const [pausado, setPausado] = useState(false);
  useEffect(() => {
    cerrar.current = onClose;
  }, [onClose]);
  useEffect(
    () => scheduleToastDismiss(() => cerrar.current(), "success", pausado),
    [titulo, mensaje, pausado],
  );
  // Con varios pedidos alcanza con el título; con uno, número y cliente.
  const detalle = mensaje.includes("\n") ? null : mensaje;
  return (
    <div
      className="notification-slide-in fixed bottom-4 right-4 z-[60] flex max-w-[calc(100%-2rem)] items-center gap-2 rounded-xl border border-teal-100 bg-white py-2 pl-3 pr-2 shadow-[0_8px_24px_rgb(15_23_42_/_14%)] sm:max-w-xs"
      onMouseEnter={() => setPausado(true)}
      onMouseLeave={() => setPausado(false)}
      onFocusCapture={() => setPausado(true)}
      onBlurCapture={() => setPausado(false)}
    >
      {icono ?? (
        <ShoppingCart
          size={16}
          aria-hidden="true"
          className="shrink-0 text-teal-700"
        />
      )}
      <div role="status" aria-live="polite" className="min-w-0 flex-1">
        <p className="truncate text-xs font-semibold text-slate-800">
          {titulo}
        </p>
        {detalle ? (
          <p className="truncate text-xs text-slate-500">{detalle}</p>
        ) : null}
      </div>
      <button
        type="button"
        onClick={onVer}
        className="shrink-0 rounded-md px-2 py-1 text-xs font-semibold text-teal-700 hover:bg-teal-50"
      >
        Ver
      </button>
      <button
        type="button"
        aria-label="Cerrar aviso"
        onClick={onClose}
        className="grid size-6 shrink-0 place-items-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600"
      >
        <X size={14} aria-hidden="true" />
      </button>
    </div>
  );
}
