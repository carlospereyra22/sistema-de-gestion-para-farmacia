import { useEffect } from "react";
import type { EmpresaDestino } from "@gestion/contracts";

import { useRecordado } from "./recordado";
import { CLAVE_DE_DESTINOS } from "./transferencias-entre-empresas";
import {
  getEmpresasDestino,
  type SucursalEnUso,
} from "./transferencias-entre-empresas-api";
import { useReintento } from "./use-reintento";

/** Las otras empresas del mismo dueño; undefined si todavía no se sabe. */
export function useEmpresasDestino({
  token,
  organizationId,
  branchId,
}: SucursalEnUso) {
  const [empresas, setEmpresas] = useRecordado<EmpresaDestino[]>(
    ...CLAVE_DE_DESTINOS,
  );
  const { fallo, setFallo, intento, reintentar } = useReintento();
  useEffect(() => {
    let vigente = true;
    void getEmpresasDestino({ token, organizationId, branchId })
      .then((leidas) => vigente && setEmpresas(leidas))
      .catch(() => vigente && setFallo(true));
    return () => {
      vigente = false;
    };
  }, [token, organizationId, branchId, intento, setEmpresas, setFallo]);
  return { empresas, fallo, reintentar };
}
