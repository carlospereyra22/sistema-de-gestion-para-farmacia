import type { PlantillaDeEtiqueta } from "@gestion/contracts";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { NegocioDeEtiqueta } from "./barcode-labels";
import { getDocumentTemplate } from "./document-template-api";
import { useEmpresas } from "./empresas";
import { logoSinFondo } from "./logo-sin-fondo";
import { PLANTILLA_INICIAL } from "./plantilla-etiqueta";
import { traerPlantillaDeEtiqueta } from "./plantilla-etiqueta-api";
import { useRecordado } from "./recordado";

/**
 * Nombre, logo y color de la empresa para sus etiquetas (SISTEMA-208). Sin
 * permiso para ver los documentos, salen sin logo. Se piden recién al abrir.
 */
export function useNegocioDeEtiqueta(
  token: string,
  organizationId: string,
  abierto: boolean,
  nombreSiFalta = "",
): NegocioDeEtiqueta {
  const { empresas, actualId } = useEmpresas();
  const nombre =
    empresas.find((e) => e.id === actualId)?.nombre ??
    empresas[0]?.nombre ??
    nombreSiFalta;
  const [documentos, setDocumentos] = useRecordado<{
    logo: string | null;
    logoMacizo: boolean;
    color: string;
  }>("documentos-para-etiqueta", organizationId);
  useEffect(() => {
    if (!abierto) return;
    let vigente = true;
    void getDocumentTemplate(token, organizationId)
      .then(async (plantilla) => {
        const logo = await logoSinFondo(plantilla.logo);
        if (vigente) setDocumentos({ ...logo, color: plantilla.accentColor });
      })
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [abierto, token, organizationId, setDocumentos]);
  return useMemo(() => ({ nombre, ...documentos }), [nombre, documentos]);
}

/** El diseño guardado de la empresa, el mismo de «Imprimir códigos internos». */
export function useDisenoDeEtiqueta(
  token: string,
  organizationId: string,
  abierto: boolean,
) {
  const [guardado, setGuardado] = useRecordado<PlantillaDeEtiqueta>(
    "diseno-de-etiqueta",
    organizationId,
  );
  const [estado, setEstado] = useState<"trayendo" | "listo" | "fallo">(
    "trayendo",
  );
  const [vuelta, setVuelta] = useState(0);
  useEffect(() => {
    if (!abierto) return;
    let vigente = true;
    setEstado("trayendo");
    void traerPlantillaDeEtiqueta(token, organizationId)
      .then((plantilla) => {
        if (!vigente) return;
        setGuardado(plantilla);
        setEstado("listo");
      })
      .catch(() => {
        if (vigente) setEstado("fallo");
      });
    return () => {
      vigente = false;
    };
  }, [abierto, token, organizationId, vuelta, setGuardado]);
  return {
    plantilla: guardado ?? PLANTILLA_INICIAL,
    /** Hasta saber cuál es no se imprime: saldría con otro diseño. */
    listo: Boolean(guardado) || estado !== "trayendo",
    fallo: estado === "fallo",
    esElUltimoVisto: Boolean(guardado),
    reintentar: useCallback(() => setVuelta((n) => n + 1), []),
  };
}
