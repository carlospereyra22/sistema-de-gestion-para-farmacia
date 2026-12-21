import { useEffect, useMemo, useState } from "react";

import { crearMinimoDe } from "./lib/stock-minimos";
import {
  getStockMinimos,
  type ConfiguracionDeMinimos,
} from "./lib/stock-minimos-api";

/** Lo dispara la pantalla de mínimos al guardar: todo se pone al día. */
export const EVENTO_MINIMOS_GUARDADOS = "gestion:stock-minimos-guardados";
export type MinimosGuardados = {
  branchId: string;
  config: ConfiguracionDeMinimos;
};

export function avisarMinimosGuardados(detalle: MinimosGuardados) {
  window.dispatchEvent(
    new CustomEvent<MinimosGuardados>(EVENTO_MINIMOS_GUARDADOS, {
      detail: detalle,
    }),
  );
}

/**
 * Mínimos para volver a pedir de la sucursal en uso (SISTEMA-178). Sin
 * conexión responde la copia guardada de la última consulta; si nunca se
 * consultó, cada producto usa 5.
 */
export function useMinimosDeStock(
  token: string | undefined,
  organizationId: string | undefined,
  branchId: string | undefined,
) {
  const [config, setConfig] = useState<{
    branchId: string;
    config: ConfiguracionDeMinimos;
  }>();

  useEffect(() => {
    if (!token || !organizationId || !branchId) return;
    const control = new AbortController();
    getStockMinimos(token, organizationId, branchId, control.signal)
      .then((leida) => setConfig({ branchId, config: leida }))
      .catch(() => {
        // Sin permiso o sin copia: queda el mínimo predeterminado.
      });
    return () => control.abort();
  }, [token, organizationId, branchId]);

  useEffect(() => {
    const alGuardar = (evento: Event) => {
      const detalle = (evento as CustomEvent<MinimosGuardados>).detail;
      if (detalle) setConfig(detalle);
    };
    window.addEventListener(EVENTO_MINIMOS_GUARDADOS, alGuardar);
    return () =>
      window.removeEventListener(EVENTO_MINIMOS_GUARDADOS, alGuardar);
  }, []);

  const actual =
    config && config.branchId === branchId ? config.config : undefined;
  return useMemo(() => crearMinimoDe(actual), [actual]);
}

/** Cambia cada vez que se guardan mínimos: para volver a pedir indicadores. */
export function useMinimosGuardados() {
  const [vez, setVez] = useState(0);
  useEffect(() => {
    const alGuardar = () => setVez((actual) => actual + 1);
    window.addEventListener(EVENTO_MINIMOS_GUARDADOS, alGuardar);
    return () =>
      window.removeEventListener(EVENTO_MINIMOS_GUARDADOS, alGuardar);
  }, []);
  return vez;
}
