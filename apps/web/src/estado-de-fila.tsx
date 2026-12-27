import type { ReactNode } from "react";
import {
  Ban,
  Check,
  Clock,
  FileMinus2,
  FilePlus2,
  PackageCheck,
  X,
} from "lucide-react";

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
 * Una venta con notas de crédito: en ámbar y con su ícono, para que se
 * distinga del resto de la lista de una mirada (SISTEMA-211).
 */
export const ICONO_NOTA_DE_CREDITO = <FileMinus2 size={16} />;
/** Una nota de débito, o la venta que la tiene (SISTEMA-207). */
export const ICONO_NOTA_DE_DEBITO = <FilePlus2 size={16} />;
export function NotasDeLaFila({
  notasCredito,
  notasDebito,
}: {
  notasCredito?: number;
  notasDebito?: number;
}) {
  const notas = [
    ["crédito", notasCredito ?? 0],
    ["débito", notasDebito ?? 0],
  ] as const;
  return notas.map(([cual, cuantas]) =>
    cuantas ? (
      <span
        key={cual}
        className="mt-0.5 block w-fit rounded-md bg-amber-50 px-1.5 py-0.5 font-semibold text-amber-800"
      >
        {cuantas} {cuantas === 1 ? "nota" : "notas"} de {cual}
      </span>
    ) : null,
  );
}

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
