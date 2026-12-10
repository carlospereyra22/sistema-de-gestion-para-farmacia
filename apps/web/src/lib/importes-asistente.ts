/**
 * Importes del asistente de la gestión (SISTEMA-135, de lib/cuenta-drogueria
 * de la droguería): en centavos, sin pasar por decimales flotantes.
 */

/** "$ 1.234,56" desde centavos (string o bigint), sin redondear. */
export function pesos(minor: string | bigint): string {
  const texto = typeof minor === "bigint" ? minor.toString() : minor;
  const negativo = texto.startsWith("-");
  const digitos = (negativo ? texto.slice(1) : texto).padStart(3, "0");
  const enteros = digitos
    .slice(0, -2)
    .replace(/^0+(?=\d)/, "")
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${negativo ? "-" : ""}$ ${enteros},${digitos.slice(-2)}`;
}

/** "1.250,50" o "1250.5" → 125050 centavos; null si no es un importe. */
export function importeAMinor(texto: string): number | null {
  const limpio = texto.replace(/[\s$.]/g, "").replace(",", ".");
  if (!/^\d{1,13}(\.\d{1,2})?$/.test(limpio)) return null;
  const [enteros = "0", decimales = ""] = limpio.split(".");
  const minor = Number(enteros) * 100 + Number(decimales.padEnd(2, "0"));
  return Number.isSafeInteger(minor) ? minor : null;
}

/**
 * Cobro de cuenta corriente desde el asistente (SISTEMA-135): en farmacia
 * cada cobro se imputa a renglones de las compras. Se imputa de lo más
 * viejo a lo más nuevo, hasta el importe. Null si el importe supera lo
 * pendiente (Cuentas corrientes no cobra de más).
 */
export function imputarALoMasViejo(
  items: readonly {
    saleItemId: string;
    pendingMinor: string;
    createdAt: string | null;
    porEnviar?: boolean;
  }[],
  importeMinor: number,
): { saleItemId: string; amountMinor: number }[] | null {
  let falta = importeMinor;
  const imputaciones: { saleItemId: string; amountMinor: number }[] = [];
  const ordenados = items
    .filter((i) => !i.porEnviar && Number(i.pendingMinor) > 0)
    .sort((a, b) => (a.createdAt ?? "").localeCompare(b.createdAt ?? ""));
  for (const item of ordenados) {
    if (falta <= 0) break;
    const parte = Math.min(falta, Number(item.pendingMinor));
    imputaciones.push({ saleItemId: item.saleItemId, amountMinor: parte });
    falta -= parte;
  }
  return falta > 0 ? null : imputaciones;
}
