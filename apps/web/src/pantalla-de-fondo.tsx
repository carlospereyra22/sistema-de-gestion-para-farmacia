import { memo, type ReactNode } from "react";

import { Contencion } from "./contencion";
import { sigueQuieta, type EstadoDeFondo } from "./lib/pantalla-de-fondo";

/**
 * Una pantalla que queda montada aunque no se vea (Inicio, Ventas, Caja,
 * Cuentas corrientes, Proveedores, Reportes) para volver al instante y sin
 * perder lo que tenía. Mientras sigue oculta no se vuelve a dibujar con cada
 * cambio del shell (SISTEMA-180): con varias abiertas, cada clic en otra
 * pantalla las redibujaba a todas. Se dibuja al ocultarse (para que sepa que
 * ya no se ve), al mostrarse (con lo último) y si cambia la `clave` (otra
 * empresa o sucursal: se arma de nuevo enseguida, no al volver).
 */
export const PantallaDeFondo = memo(function PantallaDeFondo({
  activa,
  clave,
  children,
}: EstadoDeFondo & { children: ReactNode }) {
  // Si falla, falla sólo esta pantalla; al volver a entrar se prueba de nuevo.
  return (
    <Contencion clave={`${clave}:${activa}`} oculta={!activa}>
      {children}
    </Contencion>
  );
}, sigueQuieta);
