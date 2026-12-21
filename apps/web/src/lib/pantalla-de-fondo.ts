export type EstadoDeFondo = { activa: boolean; clave: string };

/**
 * Si una pantalla de fondo puede saltearse el dibujo (SISTEMA-180): sólo
 * mientras sigue oculta y es la misma (misma empresa y sucursal).
 */
export const sigueQuieta = (antes: EstadoDeFondo, ahora: EstadoDeFondo) =>
  !antes.activa && !ahora.activa && antes.clave === ahora.clave;
