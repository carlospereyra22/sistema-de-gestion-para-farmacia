import { useEffect, useState } from "react";
import type { EmpresaVinculada, ProveedorFiscal } from "@gestion/contracts";
import { ArrowRight, FileCheck2 } from "lucide-react";
import {
  getEmpresasVinculadas,
  getProveedorFiscal,
} from "./lib/platform-arca-api";
import { avisosDelProveedor, situacionDe } from "./lib/platform-facturacion";

type Datos = { proveedor: ProveedorFiscal; empresas: EmpresaVinculada[] };

const quienes = (empresas: readonly EmpresaVinculada[]) =>
  empresas.length === 1 ? empresas[0]!.empresa : `${empresas.length} empresas`;

/**
 * Franja del panel cuando hay algo que resolver en Facturación (SISTEMA-207):
 * un problema con el certificado, empresas que ARCA dejó de reconocer o que
 * esperan la aprobación.
 */
export function AvisoFiscal({
  datos,
  onAbrir,
}: {
  datos: Datos | undefined;
  onAbrir: () => void;
}) {
  // Sin nadie cargado para firmar, la autorización no se está usando.
  if (!datos?.proveedor.proveedor) return null;
  const esperan = datos.empresas.filter(
    (empresa) => situacionDe(empresa).situacion === "REVISAR",
  );
  const negadas = datos.empresas.filter(
    (empresa) =>
      empresa.modalidad === "DELEGATED" &&
      empresa.conexion === "DENIED" &&
      situacionDe(empresa).situacion === "PROBLEMA",
  );
  // Sin empresas todavía no apura sacar el certificado.
  const [problema] = datos.empresas.length
    ? avisosDelProveedor(datos.proveedor)
    : [];
  if (!esperan.length && !negadas.length && !problema) return null;
  const grave = problema?.tono === "rose" || negadas.length > 0;
  const una = esperan.length === 1;
  const hizo =
    datos.proveedor.ambiente === "HOMOLOGATION"
      ? `${una ? "pidió" : "pidieron"} la conexión de prueba`
      : `te ${una ? "autorizó" : "autorizaron"} en ARCA`;
  return (
    <div
      role={grave ? "alert" : "status"}
      className={`mb-4 flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3 text-sm ${grave ? "border-rose-200 bg-rose-50 text-rose-800" : "border-amber-200 bg-amber-50 text-amber-900"}`}
    >
      <FileCheck2 size={18} className="shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1 basis-60 space-y-0.5">
        {problema && (
          <p>
            <strong className="font-semibold">{problema.titulo}.</strong>{" "}
            {problema.detalle}
          </p>
        )}
        {negadas.length > 0 && (
          <p>
            <strong className="font-semibold">
              ARCA no reconoce la autorización de {quienes(negadas)}
            </strong>
            : {negadas.length === 1 ? "no puede" : "no pueden"} facturar.
          </p>
        )}
        {esperan.length > 0 && (
          <p>
            <strong className="font-semibold">
              {quienes(esperan)} {hizo}
            </strong>{" "}
            y {una ? "espera que la" : "esperan que las"} revises.
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={onAbrir}
        className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-lg border border-current/25 bg-white px-3 hover:bg-white/70"
      >
        <span className="text-sm font-semibold">Ir a Facturación</span>
        <ArrowRight size={15} aria-hidden="true" />
      </button>
    </div>
  );
}

/** Lo consulta una vez al abrir el panel. Si falla, no muestra nada. */
export function PlatformAvisoFiscal({
  token,
  onAbrir,
}: {
  token: string;
  onAbrir: () => void;
}) {
  const [datos, setDatos] = useState<Datos>();
  useEffect(() => {
    let activo = true;
    Promise.all([getProveedorFiscal(token), getEmpresasVinculadas(token)])
      .then(([proveedor, empresas]) => {
        if (activo) setDatos({ proveedor, empresas });
      })
      .catch(() => undefined);
    return () => {
      activo = false;
    };
  }, [token]);
  return <AvisoFiscal datos={datos} onAbrir={onAbrir} />;
}
