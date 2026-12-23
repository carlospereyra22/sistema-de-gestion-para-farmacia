import { useState } from "react";

/**
 * La dirección (pestaña y filtros) con la que se dejó una pantalla. Mientras se
 * la ve es la actual; en otra, la última que tuvo. Al cambiar de empresa se
 * olvida.
 */
export function useBusquedaDe<Vista extends string>(
  pantalla: Vista,
  vista: Vista,
  actual: URLSearchParams,
  empresa: string | null | undefined,
): URLSearchParams | undefined {
  const [guardada, setGuardada] = useState<{
    empresa: string | null | undefined;
    busqueda: URLSearchParams;
  }>();
  if (vista === pantalla) {
    if (guardada?.busqueda !== actual || guardada.empresa !== empresa)
      setGuardada({ empresa, busqueda: actual });
    return actual;
  }
  return guardada && guardada.empresa === empresa
    ? guardada.busqueda
    : undefined;
}
