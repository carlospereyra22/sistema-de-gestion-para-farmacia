import { useCallback, useEffect, useState } from "react";
import type { AmbienteFiscal } from "@gestion/contracts";
import {
  AlertTriangle,
  Building2,
  CloudAlert,
  CloudCheck,
  FileCheck2,
  FileKey2,
  RefreshCw,
} from "lucide-react";
import { Pestanas } from "./finanzas/piezas";
import { useEnPantalla } from "./lib/en-pantalla";
import {
  getEmpresasVinculadas,
  getEstadoDeArca,
  getProveedorFiscal,
} from "./lib/platform-arca-api";
import { PlatformApiError } from "./lib/platform-api";
import { avisosDelProveedor, situacionDe } from "./lib/platform-facturacion";
import { useRecordado } from "./lib/recordado";
import { usePlatformData } from "./lib/use-platform-data";
import { useTareaDelPanel } from "./lib/use-tarea-del-panel";
import { MiCertificado } from "./platform-facturacion-certificado";
import { EmpresasVinculadas } from "./platform-facturacion-empresas";
import {
  PlatformError,
  PlatformLoading,
  PlatformPageHeader,
} from "./platform-ui";
import { SinRespuesta } from "./sin-respuesta";
import { StatusToast } from "./status-toast";

type Pestana = "empresas" | "certificado";

/**
 * Facturación con autorización (SISTEMA-207), del lado de la plataforma: el
 * certificado con el que se firma y las empresas que lo autorizaron en ARCA.
 */
export function PlatformFacturacion({
  token,
  onVerificationExpired,
}: {
  token: string;
  onVerificationExpired: () => void;
}) {
  const proveedor = usePlatformData(
    useCallback(() => getProveedorFiscal(token), [token]),
    onVerificationExpired,
    "facturacion.proveedor",
  );
  const empresas = usePlatformData(
    useCallback(() => getEmpresasVinculadas(token), [token]),
    onVerificationExpired,
    "facturacion.empresas",
  );
  const tarea = useTareaDelPanel(onVerificationExpired);
  const [elegida, setElegida] = useEnPantalla<Pestana | undefined>(
    "facturacion.pestana",
    undefined,
  );
  const estado = proveedor.data;
  const avisos = estado ? avisosDelProveedor(estado) : [];
  const porRevisar = (empresas.data ?? []).filter(
    (empresa) => situacionDe(empresa).situacion === "REVISAR",
  ).length;
  // Sin certificado no hay nada que hacer con las empresas.
  const pestana = elegida ?? (estado?.enUso ? "empresas" : "certificado");
  const error = proveedor.error || empresas.error;
  return (
    <div className="space-y-5">
      <PlatformPageHeader
        icon={<FileCheck2 size={22} />}
        title="Facturación de las empresas"
        description="Cada empresa te autoriza en ARCA y el sistema factura con el CUIT de ella, firmando con tu certificado."
        actions={
          estado && <EstadoDeArca token={token} ambiente={estado.ambiente} />
        }
      />
      {avisos.map(({ tono, titulo, detalle }) => (
        <div
          key={titulo}
          role={tono === "rose" ? "alert" : "status"}
          className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-sm leading-6 ${tono === "rose" ? "border-rose-200 bg-rose-50 text-rose-800" : "border-amber-200 bg-amber-50 text-amber-900"}`}
        >
          <AlertTriangle
            size={18}
            aria-hidden="true"
            className="mt-0.5 shrink-0"
          />
          <div className="min-w-0">
            <p className="font-semibold">{titulo}</p>
            <p>{detalle}</p>
          </div>
        </div>
      ))}
      {error && <PlatformError>{error}</PlatformError>}
      {!estado || !empresas.data ? (
        error ? (
          <SinRespuesta
            onReintentar={() => {
              proveedor.reload();
              empresas.reload();
            }}
          />
        ) : (
          <PlatformLoading>Cargando la facturación…</PlatformLoading>
        )
      ) : (
        <>
          <Pestanas<Pestana>
            etiqueta="Facturación"
            valor={pestana}
            onChange={setElegida}
            opciones={[
              {
                id: "empresas",
                label: porRevisar
                  ? `Empresas (${porRevisar} para revisar)`
                  : "Empresas",
                icono: <Building2 size={16} />,
              },
              {
                id: "certificado",
                label: "Mi certificado",
                icono: <FileKey2 size={16} />,
              },
            ]}
          />
          {pestana === "empresas" ? (
            <EmpresasVinculadas
              token={token}
              ambiente={estado.ambiente}
              computador={estado.enUso?.alias ?? null}
              empresas={empresas.data}
              poner={empresas.poner}
              tarea={tarea}
            />
          ) : (
            <MiCertificado
              token={token}
              estado={estado}
              poner={(nuevo) => {
                // Con el primer certificado en uso se abriría Empresas: quien
                // lo activó tiene que ver cómo quedó.
                setElegida("certificado");
                proveedor.poner(nuevo);
              }}
              tarea={tarea}
            />
          )}
        </>
      )}
      {tarea.aviso && (
        <StatusToast
          key={tarea.aviso.texto}
          message={tarea.aviso.texto}
          variant={tarea.aviso.ok ? "success" : "error"}
          fijo={!tarea.aviso.ok}
          onClose={() => tarea.setAviso(undefined)}
        />
      )}
    </div>
  );
}

/** Si la factura electrónica de ARCA contesta en este momento. */
function EstadoDeArca({
  token,
  ambiente,
}: {
  token: string;
  ambiente: AmbienteFiscal;
}) {
  // Al volver al panel se ve cómo estaba mientras se vuelve a preguntar.
  const [anda, setAnda] = useRecordado<boolean | null>("facturacion.arca");
  const [vuelta, setVuelta] = useState(0);
  const [consultando, setConsultando] = useState(true);
  useEffect(() => {
    let activo = true;
    getEstadoDeArca(token)
      .then((estado) => estado.anda)
      // 422: ARCA no contestó. Otra falla es nuestra: no se sabe cómo está.
      .catch((causa: unknown) =>
        causa instanceof PlatformApiError && causa.status === 422
          ? false
          : null,
      )
      .then((valor) => {
        if (!activo) return;
        setAnda(valor);
        setConsultando(false);
      });
    return () => {
      activo = false;
    };
  }, [token, vuelta, setAnda]);
  return (
    <TarjetaDeArca
      ambiente={ambiente}
      anda={anda}
      consultando={consultando}
      onConsultar={() => {
        setConsultando(true);
        setVuelta((valor) => valor + 1);
      }}
    />
  );
}

export function TarjetaDeArca({
  ambiente,
  anda,
  consultando,
  onConsultar,
}: {
  ambiente: AmbienteFiscal;
  /** undefined: todavía no contestó. null: no se pudo preguntar. */
  anda: boolean | null | undefined;
  consultando: boolean;
  onConsultar: () => void;
}) {
  const [texto, color] =
    anda === undefined
      ? ["Consultando…", "text-slate-500"]
      : anda === null
        ? ["No se pudo consultar", "text-slate-600"]
        : anda
          ? ["Responde", "text-emerald-700"]
          : ["No responde", "text-rose-700"];
  return (
    <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white py-1.5 pl-2 pr-1.5 shadow-sm">
      <span
        aria-hidden="true"
        className={`grid size-9 place-items-center rounded-lg ${anda === false ? "bg-rose-50 text-rose-600" : "bg-marca-970 text-marca-535"}`}
      >
        {anda === false ? <CloudAlert size={18} /> : <CloudCheck size={18} />}
      </span>
      <div role="status" className="min-w-[128px]">
        <p className="text-xs text-slate-500">
          {ambiente === "PRODUCTION" ? "ARCA" : "ARCA de prueba"}
        </p>
        <p className={`text-sm font-semibold ${color}`}>{texto}</p>
      </div>
      <button
        type="button"
        aria-label="Volver a consultar si ARCA responde"
        title="Volver a consultar"
        onClick={onConsultar}
        className="grid size-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-50 hover:text-teal-700"
      >
        <RefreshCw
          size={16}
          aria-hidden="true"
          className={consultando ? "gira-si-tarda" : ""}
        />
      </button>
    </div>
  );
}
