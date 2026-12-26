import { useEffect } from "react";
import type { ResumenEntreEmpresas } from "@gestion/contracts";

import type { Transfer } from "./api";
import { hoyArgentina, mesDe } from "./finanzas";
import { useRecordado } from "./recordado";
import {
  getResumenEntreEmpresas,
  type SucursalEnUso,
} from "./transferencias-entre-empresas-api";

type Periodo = { desde: string; hasta: string };

/** Lo último que se leyó de ese período. */
export const useResumenRecordado = ({ desde, hasta }: Periodo) =>
  useRecordado<ResumenEntreEmpresas>("transferencias.resumen", desde, hasta);

/**
 * Deja leído el de este mes, y otra vez cuando cambia la lista: la ventana se
 * abre completa en lugar de verse cargando.
 */
export function useResumenListo(
  sucursal: SucursalEnUso,
  transfers: readonly Transfer[],
  seMuestra: boolean,
) {
  const { desde, hasta } = mesDe(hoyArgentina());
  const [, recordar] = useResumenRecordado({ desde, hasta });
  useEffect(() => {
    if (!seMuestra) return;
    let vigente = true;
    void getResumenEntreEmpresas(sucursal, { desde, hasta })
      .then((leido) => vigente && recordar(leido))
      .catch(() => {});
    return () => {
      vigente = false;
    };
  }, [seMuestra, transfers, sucursal, desde, hasta, recordar]);
}
