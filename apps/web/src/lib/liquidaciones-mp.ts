/**
 * Tesorería → Mercado Pago (SISTEMA-179): textos de cada cobro y del
 * tarifario. Los importes y estados los calcula la API.
 */

const MARCAS: Record<string, string> = {
  visa: "Visa",
  debvisa: "Visa",
  master: "Mastercard",
  debmaster: "Mastercard",
  amex: "American Express",
  naranja: "Naranja",
  cabal: "Cabal",
  debcabal: "Cabal",
  maestro: "Maestro",
  tarshop: "Tarjeta Shopping",
  cencosud: "Cencosud",
  argencard: "Argencard",
  cmr: "CMR",
  account_money: "Dinero en Mercado Pago",
};

const TIPOS: Record<string, string> = {
  credit_card: "crédito",
  debit_card: "débito",
  prepaid_card: "prepaga",
};

/** «Visa crédito · 6 cuotas», «Dinero en Mercado Pago». */
export function nombreDelMedio(
  medio: string | null,
  tipo: string | null,
  cuotas: number | null,
): string {
  if (!medio && !tipo) return "—";
  const marca = medio ? (MARCAS[medio] ?? medio) : "Tarjeta";
  const clase = tipo ? TIPOS[tipo] : undefined;
  const texto = clase ? `${marca} ${clase}` : marca;
  return cuotas && cuotas > 1 ? `${texto} · ${cuotas} cuotas` : texto;
}

/** 410 puntos básicos → «4,10 %». */
export function porcentaje(bps: number): string {
  return `${(bps / 100).toFixed(2).replace(".", ",")} %`;
}

export const ESTADO_LIQUIDACION = {
  SIN_DATOS: { texto: "Sin datos todavía", tono: "muted" },
  A_LIBERAR: { texto: "A liberar", tono: "warning" },
  ACREDITADO: { texto: "Acreditado", tono: "ok" },
  DEVUELTO: { texto: "Devuelto", tono: "danger" },
} as const;
