import { AlertTriangle, ArrowRight } from "lucide-react";
import { Boton } from "./boton";
import type { AvisoFiscal, SeccionFiscal } from "./lib/alta-fiscal";

const TONO: Record<AvisoFiscal["tono"], string> = {
  rose: "border-rose-200 bg-rose-50 text-rose-800",
  amber: "border-amber-200 bg-amber-50 text-amber-900",
};

/** Lo que impide facturar o va a impedirlo, con el botón para resolverlo. */
export function AvisosFiscales({
  avisos,
  abierta,
  onIr,
}: {
  avisos: readonly AvisoFiscal[];
  /** Lo que ya se está viendo: ahí el botón no llevaría a ningún lado. */
  abierta?: SeccionFiscal;
  onIr?: (seccion: SeccionFiscal) => void;
}) {
  if (!avisos.length) return null;
  return (
    <div className="space-y-3">
      {avisos.map(({ tono, titulo, detalle, ir }) => (
        <div
          key={titulo}
          role={tono === "rose" ? "alert" : "status"}
          className={`flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3 text-sm leading-6 ${TONO[tono]}`}
        >
          <AlertTriangle
            size={20}
            aria-hidden="true"
            className="shrink-0 self-start"
          />
          <div className="min-w-0 flex-1 basis-56">
            <p className="font-semibold">{titulo}</p>
            <p className="break-words">{detalle}</p>
          </div>
          {ir && ir !== abierta && onIr && (
            <Boton icono={<ArrowRight size={15} />} onClick={() => onIr(ir)}>
              Resolverlo
            </Boton>
          )}
        </div>
      ))}
    </div>
  );
}
