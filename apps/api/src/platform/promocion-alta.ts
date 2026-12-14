/**
 * Promoción de alta (SISTEMA-152): días de prueba y descuento en los primeros
 * cobros. Vive en `PlatformSetting` y se edita desde Planes; cada alta copia la
 * vigente a su suscripción, así un cambio vale sólo para las altas futuras.
 */
export type PromocionAlta = {
  trialDays: number;
  discountPercent: number;
  discountedCharges: number;
};

export const PROMOCION_ALTA_KEY = "promocionAlta";

/** Lo mismo que carga la migración, por si la fila no estuviera. */
const PROMOCION_INICIAL: PromocionAlta = {
  trialDays: 30,
  discountPercent: 50,
  discountedCharges: 1,
};

const entero = (value: unknown, min: number, max: number) =>
  typeof value === "number" &&
  Number.isInteger(value) &&
  value >= min &&
  value <= max
    ? value
    : null;

/** Un valor guardado que no se puede leer cae en la promoción inicial, campo por campo. */
export function leerPromocion(value: unknown): PromocionAlta {
  const raw =
    value && typeof value === "object"
      ? (value as Record<string, unknown>)
      : {};
  return {
    trialDays: entero(raw.trialDays, 0, 90) ?? PROMOCION_INICIAL.trialDays,
    discountPercent:
      entero(raw.discountPercent, 0, 100) ?? PROMOCION_INICIAL.discountPercent,
    discountedCharges:
      entero(raw.discountedCharges, 0, 12) ??
      PROMOCION_INICIAL.discountedCharges,
  };
}
