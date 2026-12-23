import { parseDiscountDraft } from "./discount-editor";
export type ProductDiscountMode = "percent" | "amount";
/** Bajar (descuento) o subir (aumento, SISTEMA-184) el precio. */
export type SignoDeAjuste = "-" | "+";
/** Un aumento admite hasta 1000 %; más es un error de tipeo. */
export const MAXIMO_AUMENTO_CENTESIMOS = 100_000;
export function discountedUnitPrice(
  base: number,
  draft: string,
  mode: ProductDiscountMode,
  signo: SignoDeAjuste = "-",
): number | undefined {
  const value = parseDiscountDraft(draft);
  if (!Number.isSafeInteger(base) || base < 0 || value === undefined)
    return undefined;
  if (signo === "+") {
    if (mode === "amount") {
      const precio = base + value;
      return Number.isSafeInteger(precio) ? precio : undefined;
    }
    if (value > MAXIMO_AUMENTO_CENTESIMOS) return undefined;
    return Number((BigInt(base) * BigInt(10000 + value) + 5000n) / 10000n);
  }
  if (mode === "amount") return value <= base ? base - value : undefined;
  if (value > 10000) return undefined;
  return Number((BigInt(base) * BigInt(10000 - value) + 5000n) / 10000n);
}
/** Diferencia con el precio de lista, sin signo (el signo se muestra aparte). */
export function productDiscountDraft(
  base: number,
  price: number,
  mode: ProductDiscountMode,
): string {
  const diferencia = Math.abs(base - price);
  const value =
    mode === "amount" ? diferencia / 100 : base ? (diferencia * 100) / base : 0;
  return value === 0
    ? ""
    : value.toFixed(2).replace(/\.00$/, "").replace(".", ",");
}
