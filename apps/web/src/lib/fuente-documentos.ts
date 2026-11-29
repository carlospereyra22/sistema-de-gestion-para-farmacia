import interWoff2 from "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url";

/**
 * Letra de los documentos impresos (SISTEMA-124, viene de la droguería): Inter.
 * Los A4 se dibujan en un marco aparte (srcdoc) que no hereda la letra de la
 * página, así que la cargan desde el archivo que viene con la web (anda sin
 * internet). La dirección va completa: un srcdoc no resuelve rutas relativas.
 */
export const FAMILIA_DOCUMENTOS =
  '"Inter Variable",Inter,"Segoe UI",Arial,sans-serif';

export function fuenteDocumentos(): string {
  const url =
    typeof window === "undefined"
      ? interWoff2
      : new URL(interWoff2, window.location.href).href;
  return `@font-face{font-family:"Inter Variable";font-style:normal;font-display:swap;font-weight:100 900;src:url("${url}") format("woff2")}`;
}
