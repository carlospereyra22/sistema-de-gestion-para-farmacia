import { ArrowRight } from "lucide-react";

/**
 * Cuánto hay en el lote, cuánto se envía y cuánto queda después de la
 * transferencia (SISTEMA-71). El stock es el que ve esta PC, también sin
 * conexión. Sin un lote elegido queda en blanco: al elegirlo no se corre nada.
 */
export function TransferStockSummary({
  available,
  sending,
}: {
  available: number | undefined;
  sending: number;
}) {
  const enviadas =
    available === undefined
      ? undefined
      : Math.min(Math.max(0, sending), available);
  const queda = available === undefined ? undefined : available - enviadas!;
  const cifra = (n: number | undefined) =>
    n === undefined ? "—" : n.toLocaleString("es-AR");
  const color = (con: string) =>
    available === undefined ? "text-slate-300" : con;
  return (
    <div
      aria-label="Stock del lote"
      className="grid grid-cols-[1fr_auto_1fr_auto_1fr] items-center rounded-xl border border-slate-200 bg-slate-50 px-2 py-1 text-center"
    >
      <div>
        <p className="text-sm text-slate-500">En el lote</p>
        <p
          className={`text-lg/6 font-semibold tabular-nums ${color("text-slate-800")}`}
        >
          {cifra(available)}
        </p>
      </div>
      <ArrowRight size={16} aria-hidden className="text-slate-300" />
      <div>
        <p className="text-sm text-teal-700">Enviás</p>
        <p
          className={`text-lg/6 font-semibold tabular-nums ${color("text-teal-700")}`}
        >
          {cifra(enviadas)}
        </p>
      </div>
      <ArrowRight size={16} aria-hidden className="text-slate-300" />
      <div>
        <p className="text-sm text-slate-500">Te queda</p>
        <p
          className={`text-lg/6 font-semibold tabular-nums ${color(queda === 0 ? "text-amber-600" : "text-slate-800")}`}
        >
          {cifra(queda)}
        </p>
      </div>
    </div>
  );
}
