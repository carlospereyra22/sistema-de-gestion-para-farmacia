import type { PagoOnline } from "./api";

/**
 * Lo que ve el cliente de su pago online (SISTEMA-179), en palabras. Nunca
 * datos de la tarjeta: sólo marca, tipo y cuotas, como los informa el
 * procesador.
 */

const MARCA: Record<string, string> = {
  visa: "Visa",
  master: "Mastercard",
  amex: "American Express",
  naranja: "Naranja X",
  cabal: "Cabal",
  debvisa: "Visa Débito",
  debmaster: "Mastercard Débito",
  maestro: "Maestro",
  debcabal: "Cabal Débito",
  account_money: "Dinero en Mercado Pago",
};

/** «Con Visa crédito, 3 cuotas sin interés» o «Con Mercado Pago». */
export function comoSePagoEnElCatalogo(pago: PagoOnline | null): string {
  if (!pago) return "Pagado online";
  if (pago.tipo === "BILLETERA" && !pago.marca) return "Con Mercado Pago";
  const marca = pago.marca ? (MARCA[pago.marca] ?? pago.marca) : "tarjeta";
  const tipo = marca.includes("Débito")
    ? ""
    : pago.tipoDeTarjeta === "debit_card"
      ? " débito"
      : pago.tipoDeTarjeta === "credit_card"
        ? " crédito"
        : "";
  const cuotas =
    pago.cuotas && pago.cuotas > 1
      ? `, ${pago.cuotas} cuotas${pago.sinInteres ? " sin interés" : ""}`
      : ", en un pago";
  return `Con ${marca}${tipo}${cuotas}`;
}

/** «25 minutos», «2 horas» o null si ya venció. */
export function tiempoParaPagar(venceAt: string, ahora: number): string | null {
  const minutos = Math.floor((new Date(venceAt).getTime() - ahora) / 60_000);
  if (minutos < 1) return null;
  if (minutos < 120)
    return `${minutos} ${minutos === 1 ? "minuto" : "minutos"}`;
  const horas = Math.floor(minutos / 60);
  return `${horas} horas`;
}
