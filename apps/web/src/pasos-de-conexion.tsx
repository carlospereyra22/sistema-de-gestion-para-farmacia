import { AlertTriangle, CheckCircle2, Circle, Lock } from "lucide-react";

import type { PasoMp } from "./lib/mercado-pago";

const ICONO: Record<PasoMp["estado"], typeof Circle> = {
  completo: CheckCircle2,
  pendiente: Circle,
  problema: AlertTriangle,
  bloqueado: Lock,
};
const COLOR: Record<PasoMp["estado"], string> = {
  completo: "border-teal-200 bg-teal-50 text-teal-800",
  pendiente: "border-slate-200 bg-white text-slate-600",
  problema: "border-amber-200 bg-amber-50 text-amber-900",
  bloqueado: "border-slate-200 bg-slate-50 text-slate-400",
};

/**
 * Pasos para conectar una cuenta con la que se cobra, con su avance. Los
 * comparten Mercado Pago (SISTEMA-136), MODO y Payway (SISTEMA-225).
 */
export function PasosDeConexion({
  pasos,
  con,
}: {
  pasos: readonly PasoMp[];
  /** Con quién se conecta: «Mercado Pago», «MODO». */
  con: string;
}) {
  const completos = pasos.filter(({ estado }) => estado === "completo").length;
  const avance = Math.round((completos / pasos.length) * 100);
  return (
    <>
      <ol
        aria-label={`Pasos para conectar ${con}`}
        className="mt-4 grid gap-2 sm:grid-cols-3"
      >
        {pasos.map((paso, indice) => {
          const Icono = ICONO[paso.estado];
          return (
            <li
              key={paso.nombre}
              data-signo="bien"
              className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-sm ${COLOR[paso.estado]}`}
            >
              <Icono size={18} aria-hidden className="mt-0.5 shrink-0" />
              <span className="min-w-0">
                <span className="block font-medium">
                  {indice + 1}. {paso.nombre}
                </span>
                <span className="block text-xs opacity-80">
                  {paso.estado === "problema" ? "con problema" : paso.estado}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
      <div
        className="mt-4 h-2 overflow-hidden rounded-full bg-slate-200"
        role="progressbar"
        aria-label={`Avance de la conexión con ${con}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={avance}
      >
        <div
          className="h-full rounded-full bg-teal-600"
          style={{ width: `${avance}%` }}
        />
      </div>
    </>
  );
}
