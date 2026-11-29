import { CircleCheck, PackageCheck } from "lucide-react";

import { avanceAlMinimo, pesos } from "./lib/carrito";

/**
 * Avance del carrito hacia el pedido mínimo de la farmacia (SISTEMA-124): una
 * barra que se va llenando a medida que se cargan productos. Sin mínimo no
 * se muestra. La API es la que no acepta un pedido menor.
 */
export function BarraMinimo({
  totalMinor,
  minimoMinor,
  compacta = false,
  soloEnvio = false,
}: {
  /** Total a pagar del carrito (con ofertas). */
  totalMinor: string | null;
  minimoMinor: string | null | undefined;
  /** Una sola línea, para la barra fija del carrito en el celular. */
  compacta?: boolean;
  /** El mínimo vale sólo para el envío a domicilio (SISTEMA-125). */
  soloEnvio?: boolean;
}) {
  const avance = avanceAlMinimo(totalMinor, minimoMinor);
  if (!avance || !minimoMinor) return null;
  const texto = soloEnvio ? (
    avance.alcanzado ? (
      <>
        <b>Llegaste al mínimo para envío a domicilio</b> de {pesos(minimoMinor)}
        .
      </>
    ) : (
      <>
        Te faltan <b>{pesos(avance.faltaMinor)}</b> para el envío a domicilio
        (mínimo {pesos(minimoMinor)}). Retirando en la farmacia no hay mínimo.
      </>
    )
  ) : avance.alcanzado ? (
    <>
      <b>Llegaste al pedido mínimo</b> de {pesos(minimoMinor)}.
    </>
  ) : (
    <>
      Te faltan <b>{pesos(avance.faltaMinor)}</b> para el pedido mínimo de{" "}
      {pesos(minimoMinor)}.
    </>
  );
  return (
    <div className={`flex min-w-0 flex-col ${compacta ? "gap-1.5" : "gap-2"}`}>
      <p
        className={`flex min-w-0 items-center gap-1.5 ${compacta ? "text-xs" : "text-sm"} ${
          avance.alcanzado ? "text-emerald-800" : "text-slate-700"
        }`}
      >
        {avance.alcanzado ? (
          <CircleCheck
            size={compacta ? 15 : 17}
            className="shrink-0 text-emerald-600"
            aria-hidden
          />
        ) : (
          <PackageCheck
            size={compacta ? 15 : 17}
            className="shrink-0 text-teal-700"
            aria-hidden
          />
        )}
        <span className={compacta ? "truncate" : ""}>{texto}</span>
      </p>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={avance.porcentaje}
        aria-label="Avance hacia el pedido mínimo"
        className={`overflow-hidden rounded-full bg-slate-200 ${compacta ? "h-1.5" : "h-2"}`}
      >
        <div
          className={`h-full rounded-full transition-[width] duration-500 ${
            avance.alcanzado ? "bg-emerald-500" : "bg-teal-600"
          }`}
          style={{ width: `${avance.porcentaje}%` }}
        />
      </div>
    </div>
  );
}
