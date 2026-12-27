import { aumentoEnBps, type Aumento } from "./aumento-sobre-pvp";
import { BadRequestException } from "@nestjs/common";
import { createHash } from "node:crypto";

// Abrir una caja en una presentación que todavía no existe (SISTEMA-137,
// pedido del usuario: "si quiero abrir ahora y vender, tiene que crear y
// después vender"). Desde Ventas, en un solo paso: se crea el blíster o la
// unidad con los datos de la caja, queda vinculado a la caja y se abren las
// cajas pedidas. Todo en la misma transacción.

export type AbrirEnPresentacionNueva = {
  requestId: string;
  lotId: string;
  boxes: number;
  /** Cuántos blísteres o unidades trae cada caja. */
  factor: number;
  name: string;
  presentation?: string;
  saleUnit: "BLISTER" | "UNIT";
  /**
   * Recargo sobre el precio repartido, en puntos básicos (1000 = 10 %). El
   * precio es «Fraccionar precio»: base de la caja ÷ factor + recargo, y sigue
   * a la caja cuando la actualización automática le cambia la referencia.
   */
  markupBps: number;
};

/** Valida el pedido y devuelve su huella (mismo requestId, mismos datos). */
export function huellaAperturaNueva(input: AbrirEnPresentacionNueva) {
  if (
    !Number.isSafeInteger(input.boxes) ||
    input.boxes < 1 ||
    input.boxes > 1_000_000
  )
    throw new BadRequestException("Revisá cuántas cajas querés abrir.");
  if (
    !Number.isInteger(input.factor) ||
    input.factor < 2 ||
    input.factor > 1000
  )
    throw new BadRequestException(
      "Las unidades por caja tienen que ser un entero entre 2 y 1000.",
    );
  const name = input.name.trim().replace(/\s+/g, " ");
  if (name.length < 2)
    throw new BadRequestException("Escribí el nombre de la presentación.");
  if (
    !Number.isInteger(input.markupBps) ||
    input.markupBps < 0 ||
    input.markupBps > 1_000_000
  )
    throw new BadRequestException("El recargo debe estar entre 0 y 10000%.");
  return createHash("sha256")
    .update(
      JSON.stringify({
        nueva: true,
        lotId: input.lotId,
        boxes: input.boxes,
        factor: input.factor,
        name,
        presentation: input.presentation?.trim() || null,
        saleUnit: input.saleUnit,
        markupBps: input.markupBps,
      }),
    )
    .digest("hex");
}

/**
 * De qué sale el precio de lo que se abre. Una caja con precio automático
 * reparte su referencia; un blíster que ya es fraccionado (ej. referencia de
 * la caja ÷ 2 + 10 %) se abre en unidades sobre la misma referencia: ÷ 2 × 10
 * y los dos recargos juntos, así la unidad también sigue a la caja. Con precio
 * a mano, la base es el precio de hoy.
 */
export function precioDeOrigen(
  origen: {
    priceManual: boolean;
    externalReferenceSource: string | null;
    externalReferenceName: string | null;
    externalReferencePriceMinor: bigint | null;
    priceDivisor: number | null;
    priceMarkupBps: number;
    priceBaseMinor: bigint | null;
  } & Aumento,
  precioActual: bigint | null,
) {
  // Con aumento sobre el PVP, lo que se abre lo lleva también. Una caja más
  // barata que el PVP se reparte por su precio de hoy: el recargo no baja de 0.
  const aumentoBps = aumentoEnBps(origen);
  const conReferencia =
    aumentoBps >= 0 &&
    !origen.priceManual &&
    !!origen.externalReferenceSource &&
    !!origen.externalReferenceName &&
    origen.externalReferencePriceMinor != null;
  const fraccionado = !origen.priceManual && origen.priceDivisor != null;
  const base = conReferencia
    ? origen.externalReferencePriceMinor
    : fraccionado && origen.priceBaseMinor != null
      ? origen.priceBaseMinor
      : precioActual;
  const sigueLaBase =
    fraccionado && (conReferencia || origen.priceBaseMinor != null);
  return {
    conReferencia,
    base,
    divisor: sigueLaBase ? origen.priceDivisor! : 1,
    markupBps: sigueLaBase
      ? origen.priceMarkupBps
      : conReferencia
        ? aumentoBps
        : 0,
  };
}

/** Dos recargos seguidos en uno (10 % y 5 % = 15,5 %), en puntos básicos. */
export function recargoCombinado(primero: number, segundo: number) {
  return Math.round(((10000 + primero) * (10000 + segundo)) / 10000) - 10000;
}

// «x 100» son cien unidades; «x 100 ml», «x 30 g» y «x 3.5 g» son una medida
// (SISTEMA-211): un jarabe «susp.oral x 100 ml» se ofrecía en blísteres.
const UNIDADES =
  /\bx\s*(\d{1,4})\b(?![.,]\d|\s*(?:ml|l|lts?|cc|g|grs?|mg|mcg|kg|lb|oz|ds|dosis|mm|cm|mts?|m)\b)/gi;

/**
 * Cuántas unidades dice el envase que trae («comp. x 20» → 20, «blíster x 10»
 * → 10). Sin número (500 ml, jarabe) no se abre en una presentación nueva.
 * Misma regla que la web (`seAbreEnUnidades`).
 */
export function unidadesDelEnvase(...textos: (string | null | undefined)[]) {
  for (const texto of textos) {
    const numeros = [...(texto ?? "").matchAll(UNIDADES)];
    const total = Number(numeros.at(-1)?.[1]);
    if (Number.isInteger(total) && total >= 2) return total;
  }
  return null;
}
