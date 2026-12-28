import { useEffect, useState, type ReactElement } from "react";
import { FileSpreadsheet, LoaderCircle } from "lucide-react";
import { Boton } from "./boton";
import { descargar } from "./lib/finanzas";
import { exportarReporte, nombreDelExcel } from "./lib/reports-api";
import type { ReportView } from "./lib/report-view";

const SOLO_ICONO = {
  boton: "max-xl:w-10 max-xl:justify-center max-xl:px-0",
  texto: "max-xl:sr-only",
};
const AVISO_MS = 6_000;

/**
 * «Exportar»: el Excel de la pestaña con los filtros puestos (SISTEMA-217). Lo
 * arma la API, que vuelve a controlar el permiso.
 */
export function ReportExportar({
  token,
  organizationId,
  view,
}: {
  token: string;
  organizationId: string;
  view: ReportView;
}): ReactElement {
  const [estado, setEstado] = useState<"" | "armando" | "listo">("");
  const [error, setError] = useState("");
  useEffect(() => {
    if (estado !== "listo") return;
    const espera = setTimeout(() => setEstado(""), AVISO_MS);
    return () => clearTimeout(espera);
  }, [estado]);
  const exportar = async () => {
    setEstado("armando");
    setError("");
    try {
      const archivo = await exportarReporte(token, organizationId, view);
      descargar(nombreDelExcel(view), archivo, archivo.type);
      setEstado("listo");
    } catch (cause) {
      setEstado("");
      setError(
        cause instanceof Error
          ? cause.message
          : "No se pudo exportar el reporte.",
      );
    }
  };
  return (
    <div className="relative shrink-0">
      <Boton
        icono={
          estado === "armando" ? (
            <LoaderCircle size={15} className="motion-safe:animate-spin" />
          ) : (
            <FileSpreadsheet size={15} />
          )
        }
        soloIcono={SOLO_ICONO}
        ayuda="Descarga esta pestaña en Excel, con los filtros elegidos."
        disabled={estado === "armando"}
        onClick={() => void exportar()}
      >
        Exportar
      </Boton>
      {estado === "listo" || error ? (
        <p
          role={error ? "alert" : "status"}
          className={`absolute right-0 top-full z-20 mt-2 w-max max-w-[min(20rem,80vw)] rounded-lg border bg-white px-3 py-2 text-xs font-medium shadow-lg ${error ? "border-rose-200 text-rose-700" : "border-marca-908 text-marca-535"}`}
        >
          {error || "Listo: el Excel está en tus descargas."}
        </p>
      ) : null}
    </div>
  );
}
