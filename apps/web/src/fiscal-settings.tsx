import { useCallback, useEffect, useRef, useState } from "react";
import type { VinculoArca } from "@gestion/contracts";
import { FileCheck2, FlaskConical } from "lucide-react";
import { AltaFiscal } from "./alta-fiscal";
import { altaTerminada } from "./lib/alta-fiscal";
import { useMarcaEnPantalla } from "./lib/en-pantalla";
import { useRecordado } from "./lib/recordado";
import { useTarea } from "./lib/use-tarea";
import { getVinculoArca } from "./lib/vinculo-arca-api";
import { ResumenFiscal } from "./resumen-fiscal";
import { SinRespuesta } from "./sin-respuesta";
import { StatusToast } from "./status-toast";

type Props = {
  token: string;
  organizationId: string;
  /** La pestaña está a la vista: recién ahí se consulta. */
  visible: boolean;
};

/**
 * Organización → Facturación (SISTEMA-207): el alta paso a paso y, una vez
 * terminada, el resumen con sus pestañas.
 */
export function FiscalSettingsPanel(props: Props) {
  const [vista, setVista] = useState(props.visible);
  if (props.visible && !vista) setVista(true);
  // Quien no abre la pestaña no consulta nada, ni recibe un «no tenés permiso».
  return vista ? <Facturacion key={props.organizationId} {...props} /> : null;
}

function Facturacion({ token, organizationId, visible }: Props) {
  const [vinculo, setVinculo] = useRecordado<VinculoArca>("vinculo-arca");
  const [error, setError] = useState("");
  const tocada = useMarcaEnPantalla("facturacion.tocada");
  const tarea = useTarea();
  /** Cuenta los cambios: una lectura anterior nunca pisa lo que ya cambió. */
  const cambios = useRef(0);
  const poner = useCallback(
    (nuevo: VinculoArca) => {
      cambios.current++;
      setVinculo(nuevo);
      setError("");
    },
    [setVinculo],
  );
  const leer = useCallback(async () => {
    const desde = cambios.current;
    try {
      const estado = await getVinculoArca(token, organizationId);
      if (cambios.current === desde) poner(estado);
    } catch (causa) {
      setError(
        causa instanceof Error
          ? causa.message
          : "No se pudo leer el estado de la facturación.",
      );
    }
  }, [token, organizationId, poner]);
  // Al abrir la pestaña y al volver de la página de ARCA, que se abre aparte.
  useEffect(() => {
    if (!visible) return;
    const alVolver = () => {
      if (document.visibilityState === "visible") void leer();
    };
    void leer();
    document.addEventListener("visibilitychange", alVolver);
    return () => document.removeEventListener("visibilitychange", alVolver);
  }, [visible, leer]);
  useEffect(() => {
    const avisar = (evento: BeforeUnloadEvent) => {
      if (tocada.current) evento.preventDefault();
    };
    window.addEventListener("beforeunload", avisar);
    return () => window.removeEventListener("beforeunload", avisar);
  }, [tocada]);
  if (!vinculo)
    return error ? (
      <div className="grid min-h-60 place-items-center rounded-xl border border-slate-200 bg-white p-5">
        <SinRespuesta
          motivo={error}
          onReintentar={() => {
            setError("");
            void leer();
          }}
        />
      </div>
    ) : (
      <Esqueleto />
    );
  const contexto = { token, organizationId, vinculo, poner, tarea, tocada };
  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
            <FileCheck2
              size={20}
              aria-hidden="true"
              className="text-teal-700"
            />
            Facturación electrónica
          </h2>
          <p className="mt-0.5 text-sm text-slate-500">
            {altaTerminada(vinculo)
              ? "Cómo factura la empresa y con qué punto de venta."
              : "Un paso por vez. Podés dejarlo y seguir otro día donde quedaste."}
          </p>
        </div>
        {vinculo.ambiente === "HOMOLOGATION" && (
          <p className="flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-sm text-amber-900">
            <FlaskConical size={18} aria-hidden="true" className="shrink-0" />
            <span>
              <span className="font-semibold">Modo prueba.</span> Las facturas
              no tienen validez fiscal.
            </span>
          </p>
        )}
      </header>
      {altaTerminada(vinculo) ? (
        <ResumenFiscal {...contexto} />
      ) : (
        <AltaFiscal {...contexto} />
      )}
      {tarea.aviso && (
        <StatusToast
          key={tarea.aviso.texto}
          // En el alta «Continuar» está en esa esquina.
          sobreElBoton
          message={tarea.aviso.texto}
          variant={tarea.aviso.ok ? "success" : "error"}
          fijo={!tarea.aviso.ok}
          onClose={() => tarea.setAviso(undefined)}
        />
      )}
    </div>
  );
}

/** Guarda el lugar de la lista de pasos y del contenido. */
const Esqueleto = () => (
  <div
    aria-busy="true"
    aria-label="Cargando la facturación"
    className="@container aparece-si-tarda"
  >
    <div className="grid gap-5 @4xl:grid-cols-[280px_minmax(0,1fr)]">
      <div className="h-96 animate-pulse rounded-xl bg-slate-100 max-@4xl:h-20" />
      <div className="h-96 animate-pulse rounded-xl bg-slate-100" />
    </div>
  </div>
);
