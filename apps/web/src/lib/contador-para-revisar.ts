import { textoDelContador } from "./pedidos-catalogo-sin-ver";

/**
 * Numerito de la pestaña Para revisar (SISTEMA-209): lo que falta ver, igual que
 * en el menú; ya visto, cuántos quedan pendientes.
 */
export function contadorParaRevisar(
  paraRevisar: { total: number; sinVer: number } | undefined,
) {
  const texto = textoDelContador(
    paraRevisar?.sinVer || paraRevisar?.total || 0,
  );
  return texto ? { texto, nuevo: Boolean(paraRevisar?.sinVer) } : null;
}
