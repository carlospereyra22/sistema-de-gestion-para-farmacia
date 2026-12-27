import { Check, Copy } from "lucide-react";
import { Boton } from "./boton";
import { useCopiar } from "./lib/use-copiar";

/** Un dato que hay que llevar a otra página, bien a la vista y con «Copiar». */
export function DatoParaCopiar({
  etiqueta,
  valor,
  copia = valor,
}: {
  etiqueta: string;
  valor: string;
  /** Lo que se copia, si no es igual a lo que se ve (un CUIT sin guiones). */
  copia?: string;
}) {
  const { estado, copiar } = useCopiar();
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
      <div className="min-w-0 flex-1 basis-40">
        <p className="text-sm text-slate-500">{etiqueta}</p>
        <p className="mt-0.5 select-all break-words text-base font-semibold tabular-nums text-slate-900">
          {valor}
        </p>
        {estado === "fallo" && (
          <p role="alert" className="mt-1 text-sm text-amber-800">
            No se pudo copiar: marcalo con el mouse y copialo a mano.
          </p>
        )}
      </div>
      <Boton
        icono={estado === "copiado" ? <Check size={15} /> : <Copy size={15} />}
        aria-label={`Copiar ${etiqueta}`}
        onClick={() => void copiar(copia)}
        className="min-w-[112px]"
      >
        {estado === "copiado" ? "Copiado" : "Copiar"}
      </Boton>
    </div>
  );
}
