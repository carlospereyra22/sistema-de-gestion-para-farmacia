import type { NivelStock } from "./api";

/**
 * Lógica de la lista de Productos del catálogo (SISTEMA-133, de DRO-34 de la
 * droguería): lo que se muestra de cada renglón. Los precios los da la API;
 * acá sólo se presentan. En farmacias el catálogo es para el público: sin PVP
 * de referencia ni descuentos sobre él.
 */

/** Palabra de cada nivel del semáforo de stock: nunca sólo el color. */
export const TEXTO_STOCK: Record<NivelStock, string> = {
  SIN: "Sin stock",
  BAJO: "Bajo",
  MEDIO: "Medio",
  ALTO: "Alto",
};

const DIA_Y_MES = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit",
  month: "2-digit",
  timeZone: "America/Argentina/Buenos_Aires",
});

/**
 * "Hasta 15/12": el último día en que vale la oferta. El fin es el momento
 * en que deja de valer (a menudo la medianoche del día siguiente), por eso
 * se muestra el día del instante anterior.
 */
export function textoHasta(hasta: string | null | undefined): string | null {
  if (!hasta) return null;
  const fin = new Date(hasta).getTime();
  if (Number.isNaN(fin)) return null;
  return `Hasta ${DIA_Y_MES.format(new Date(fin - 1))}`;
}
