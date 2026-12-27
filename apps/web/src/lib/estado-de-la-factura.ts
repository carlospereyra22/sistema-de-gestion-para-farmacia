import { esNotaDeDebito } from "@gestion/fiscal";
import type { FiscalTrial } from "./api";

// Qué se le dice a quien cobró mientras la factura no está autorizada. El cobro
// ya quedó registrado: ningún mensaje invita a repetir la venta (SISTEMA-207).

export type AvisoDeLaFactura = {
  tono: "espera" | "problema";
  titulo: string;
  texto: string;
  /** Lo que contestó ARCA o el servidor. */
  detalle?: string;
};

/**
 * Rechazos por a quién se le factura: tipo y número de documento (10013, 10015,
 * 10069) y su condición frente al IVA (10242, 10243, 10246).
 */
const RECEPTOR = /\b(10013|10015|10069|10242|10243|10246)\b/;

export function avisoDeLaFactura({
  status,
  detail,
  voucherType = 0,
}: Pick<FiscalTrial, "status" | "detail"> & {
  /** Para nombrar bien una nota de débito, que es otro cobro (SISTEMA-207). */
  voucherType?: number;
}): AvisoDeLaFactura | null {
  const detalle = detail?.trim() || undefined;
  const nota = esNotaDeDebito(voucherType);
  const comprobante = nota ? "nota de débito" : "factura";
  switch (status) {
    case "AUTHORIZED":
      return null;
    case "HELD":
      return {
        tono: "espera",
        titulo: "Factura en espera de caja",
        texto:
          "La venta se cobró sin caja abierta. La factura se emite cuando incorpores el cobro a una caja, en Caja → Cobros pendientes. Todavía no se envió nada a ARCA; no repitas la venta.",
      };
    case "REJECTED":
      return {
        tono: "problema",
        titulo: `ARCA rechazó la ${comprobante}`,
        texto: nota
          ? "El cobro sigue registrado: no lo repitas. Se puede volver a emitir o, si no corresponde, anularla desde el historial."
          : RECEPTOR.test(detalle ?? "")
            ? "ARCA rechazó los datos del receptor. Revisá la condición frente al IVA y el CUIT del cliente. La venta y el cobro siguen registrados."
            : "La venta y el cobro siguen registrados: no la repitas. Se puede volver a emitir para esta misma venta.",
        detalle,
      };
    case "REVIEW":
      return {
        tono: "problema",
        titulo: "La tiene que revisar el encargado",
        texto:
          "Hay una diferencia de numeración. El encargado debe revisar esta serie. El cobro quedó registrado: no vuelvas a cobrar.",
        detalle,
      };
    default:
      return {
        tono: "espera",
        titulo:
          status === "QUEUED" ? "Falta enviarla a ARCA" : "Esperando a ARCA",
        texto:
          status === "QUEUED"
            ? `El cobro quedó registrado. La ${comprobante} se envía sola en unos minutos. No vuelvas a cobrar.`
            : `El cobro quedó registrado. Estamos verificando si ARCA autorizó la ${comprobante}. No vuelvas a cobrar.`,
        detalle,
      };
  }
}
