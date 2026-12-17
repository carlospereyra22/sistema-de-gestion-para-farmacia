// Precio general cambiado desde Listas de precios (SISTEMA-161): si el precio
// se calculaba solo, queda a mano, como cuando se cambia en el editor.

/**
 * Hay que marcarlo a mano si el precio sale del PVP (vinculado) o de la caja
 * (fraccionado) y todavía no estaba a mano.
 */
export function precioQueQuedaAMano(p: {
  externalReferenceSource: string | null;
  externalReferenceName: string | null;
  priceManual: boolean;
  priceDivisor: number | null;
}) {
  if (p.priceManual) return false;
  const vinculado = Boolean(
    p.externalReferenceSource && p.externalReferenceName,
  );
  return vinculado || p.priceDivisor != null;
}
