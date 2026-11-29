import type { Paleta } from "@gestion/tema";

/**
 * La paleta de la farmacia que está aplicada (SISTEMA-124), para lo que no lee
 * variables CSS (los gráficos de Reportes). La fija la app al ingresar.
 */
let actual: Paleta | null = null;

export const paletaActiva = () => actual;

export function fijarPaletaActiva(paleta: Paleta | null) {
  actual = paleta;
}
