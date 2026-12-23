import { formatAmountTyping } from "./amount-typing";
import { discountDraft, parseDiscountDraft } from "./discount-editor";
import { MAXIMO_AUMENTO_CENTESIMOS } from "./product-discount";

// El backend sigue recibiendo un importe: el porcentaje solo se convierte en la web.
export function percentToDiscountMinor(
  percent: string,
  subtotalMinor: number,
  /** Tope en centésimos: 100 % en un descuento. */
  maximo = 10_000,
): number | undefined {
  // parseDiscountDraft devuelve centesimos: 12,5 % -> 1250.
  const hundredths = parseDiscountDraft(percent);
  if (
    hundredths === undefined ||
    hundredths > maximo ||
    !Number.isSafeInteger(subtotalMinor) ||
    subtotalMinor < 0
  )
    return undefined;
  return Number(
    (BigInt(subtotalMinor) * BigInt(hundredths) + 5_000n) / 10_000n,
  );
}

/** Lo que se escribió en el descuento (o aumento) general de la venta. */
export type DescuentoEscrito = {
  mode: "percent" | "amount";
  draft: string;
  signo: "-" | "+";
};

/**
 * Con qué arranca el campo del descuento general. Se arma de nuevo al volver de
 * otra pantalla, del Historial o al retomar una venta: si arrancara vacío le
 * sacaría a la venta el descuento que ya tenía (SISTEMA-194). Sigue lo escrito
 * si da justo lo que la venta tiene aplicado; si no, manda el importe aplicado.
 */
export function descuentoAlAbrir({
  escrito,
  subtotalMinor,
  descuentoMinor,
  aumentoMinor,
  signoInicial,
}: {
  escrito: DescuentoEscrito | undefined;
  subtotalMinor: number;
  descuentoMinor: number;
  aumentoMinor: number;
  signoInicial: "-" | "+";
}): DescuentoEscrito {
  const aplicado = aumentoMinor || descuentoMinor;
  if (!aplicado)
    return {
      mode: escrito?.mode ?? "percent",
      draft: "",
      signo: signoInicial,
    };
  const signo = aumentoMinor ? "+" : "-";
  const daLoMismo =
    escrito?.signo === signo &&
    (escrito.mode === "percent"
      ? percentToDiscountMinor(
          escrito.draft,
          subtotalMinor,
          signo === "+" ? MAXIMO_AUMENTO_CENTESIMOS : undefined,
        )
      : parseDiscountDraft(escrito.draft)) === aplicado;
  return daLoMismo
    ? escrito
    : {
        mode: "amount",
        draft: formatAmountTyping(discountDraft(aplicado)),
        signo,
      };
}
