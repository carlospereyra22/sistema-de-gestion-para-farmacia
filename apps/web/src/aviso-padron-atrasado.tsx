import { TriangleAlert } from "lucide-react";
import { useTextosDelRubro } from "./lib/empresas";

/**
 * El padrón oficial, las listas o AlfaBeta no se actualizan hace más de un día (SISTEMA-165).
 * Se muestra hasta que una actualización sale bien.
 */
export function AvisoPadronAtrasado({ desde }: { desde: string }) {
  const t = useTextosDelRubro();
  return (
    <div
      role="status"
      className="mb-2 flex w-full items-start gap-3 rounded-xl border border-rose-100 bg-rose-50/60 p-3"
    >
      <span className="mt-0.5 rounded-lg bg-white p-2 text-rose-600">
        <TriangleAlert size={17} aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <strong className="block text-xs font-semibold text-slate-700">
          {t("Precios de medicamentos sin actualizar")}
        </strong>
        <span className="mt-1 block text-[11px] leading-5 text-slate-600">
          La última actualización completa fue el{" "}
          {new Date(desde).toLocaleString("es-AR", {
            timeZone: "America/Argentina/Buenos_Aires",
            hourCycle: "h23",
            day: "2-digit",
            month: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
          })}
          . Revisá los precios antes de vender.
        </span>
      </span>
    </div>
  );
}
