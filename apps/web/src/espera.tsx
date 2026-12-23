import type { ReactNode } from "react";

/**
 * Cartel de espera («Cargando…», «Consultando…») que sólo se ve si la
 * respuesta tarda (SISTEMA-194): cuando llega enseguida, la pantalla pasa de
 * una vez a los datos en lugar de mostrar un texto que titila.
 *
 * Para un párrafo entero alcanza con la clase `aparece-si-tarda`.
 */
export function Espera({ children }: { children: ReactNode }) {
  return <span className="aparece-si-tarda">{children}</span>;
}
