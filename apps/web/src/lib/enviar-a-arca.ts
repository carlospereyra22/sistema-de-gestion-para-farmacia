import type { SaleFiscalCapabilities } from "@gestion/contracts";
import { FACTURA_C } from "@gestion/fiscal";
import type { Sale } from "./api";

// Mandar a ARCA una venta hecha con comprobante interno (SISTEMA-65). La web
// sólo anticipa lo que va a validar el servidor, que es quien decide.

export const DIAS_PARA_FACTURAR = 30;
const DIA_MS = 24 * 60 * 60 * 1000;

/** ¿La factura lleva IVA y la venta no guardó el de algún renglón? */
export const usaElIvaDeHoy = (
  sale: Pick<Sale, "items">,
  tipo: number | undefined,
) =>
  tipo !== undefined &&
  tipo !== FACTURA_C &&
  sale.items.some((item) => item.vatRate === null);

/** Por qué no se puede enviar la venta a ARCA, o null si se puede. */
export function motivoParaNoEnviarAArca(
  sale: Pick<
    Sale,
    "status" | "documentType" | "completedAt" | "notaDeDebitoDe"
  >,
  capabilities: SaleFiscalCapabilities | null | undefined,
  ahora: number,
): string | null {
  if (sale.status !== "COMPLETED") return "La venta está anulada.";
  if (sale.documentType !== "INTERNAL") return "La venta ya tiene factura.";
  if (
    sale.completedAt &&
    ahora - Date.parse(sale.completedAt) > DIAS_PARA_FACTURAR * DIA_MS
  )
    return `Pasaron más de ${DIAS_PARA_FACTURAR} días desde la venta: ya no se puede enviar a ARCA.`;
  if (!capabilities?.voucherTypes.length)
    return (
      capabilities?.reason ||
      "Configurá la facturación para enviar ventas a ARCA."
    );
  if (sale.notaDeDebitoDe && !sale.notaDeDebitoDe.factura)
    return "Primero enviá a ARCA la venta original: la nota de débito se suma a su factura.";
  return null;
}
