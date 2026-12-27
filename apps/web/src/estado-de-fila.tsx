import type { ReactNode } from "react";
import { Ban, Check, Clock, PackageCheck, X } from "lucide-react";

const TONOS = {
  verde: { recuadro: "bg-emerald-50 text-emerald-700", Icono: Check },
  ambar: { recuadro: "bg-amber-50 text-amber-700", Icono: Clock },
  azul: { recuadro: "bg-sky-50 text-sky-700", Icono: Check },
  rojo: { recuadro: "bg-rose-50 text-rose-700", Icono: Ban },
  gris: { recuadro: "bg-slate-100 text-slate-500", Icono: X },
};
export type TonoDeEstado = keyof typeof TONOS;

/** Entregado: terminó, no sólo está confirmado. */
export const ICONO_ENTREGADO = <PackageCheck size={16} />;

/**
 * El estado en la fila de un listado (SISTEMA-211): el ícono en su recuadro de
 * color y, al lado, el estado con su aclaración abajo. Reemplaza las píldoras
 * con texto suelto, que se veían chicas y desalineadas.
 */
export function EstadoDeFila({
  tono,
  icono,
  detalle,
  children,
}: {
  tono: TonoDeEstado;
  /** Por defecto, el del tono. */
  icono?: ReactNode;
  detalle?: ReactNode;
  children: ReactNode;
}) {
  const { recuadro, Icono } = TONOS[tono];
  return (
    <span className="flex items-center gap-2.5">
      <span
        aria-hidden
        className={`grid size-8 shrink-0 place-items-center rounded-lg ${recuadro}`}
      >
        {icono ?? <Icono size={16} />}
      </span>
      <span className="min-w-0">
        <span className="block whitespace-nowrap text-sm font-medium text-slate-800">
          {children}
        </span>
        {detalle ? (
          <span className="block whitespace-nowrap text-xs text-slate-500">
            {detalle}
          </span>
        ) : null}
      </span>
    </span>
  );
}
