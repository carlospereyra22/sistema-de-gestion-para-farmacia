import type { AmbienteFiscal } from "./vinculo-arca";

/**
 * Notas de débito de una venta (SISTEMA-207): importes que se le suman. Cada
 * una es otra venta. Importes en centavos como texto.
 */
export type NotaDebito = {
  /** La venta que registró la nota: con ella se imprime, reenvía o anula. */
  saleId: string;
  date: string;
  reason: string;
  totalMinor: string;
  method: string;
  cancelled: boolean;
  /** null si es interna: no va a ARCA. */
  fiscal: {
    environment: AmbienteFiscal;
    status: string;
    voucherType: number;
    point: number;
    number: number | null;
    detail: string | null;
  } | null;
};

export type NotasDebitoVenta = {
  /** Qué nota corresponde; null si no se puede hacer (ver `motivo`). */
  tipo: "INTERNA" | "FACTURA" | "FACTURA_PRUEBA" | null;
  motivo: string | null;
  /** El cliente de la venta puede pagarla en su cuenta corriente. */
  cuentaCorriente: boolean;
  /** Sólo en facturas A y B: hay que elegir el IVA, y se propone éste. */
  alicuotaSugerida: "IVA_21" | "IVA_10_5" | "EXENTO" | null;
  notas: NotaDebito[];
};
