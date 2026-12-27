/** Presentation only. Monetary values are persisted minor units, never recomputed by the printer. */
export interface ThermalTicket {
  /** credit: nota de crédito interna (SISTEMA-110). */
  kind: "sale" | "account" | "credit";
  id: string;
  number: string;
  date: string;
  store: {
    printDensity?: number;
    name: string;
    address?: string;
    contact?: string;
    logoRaster?: string;
  };
  branch: string;
  cashier?: string;
  customer: string;
  cancelled?: boolean;
  /**
   * Nota de débito interna (SISTEMA-207). A qué venta se suma va en `note`, que
   * también imprimen los agentes ya instalados. La de una factura se imprime
   * con los datos de ARCA.
   */
  debitNote?: boolean;
  items: {
    name: string;
    quantity?: number;
    unitPriceMinor?: string;
    amountMinor: string;
  }[];
  subtotalMinor?: string;
  /** Descuento total (ofertas + general): subtotal − descuento = total. */
  discountMinor?: string;
  /**
   * Parte del descuento que viene de ofertas (SISTEMA-103). Los renderizadores
   * nuevos muestran cada oferta y el resto como "Descuento"; los anteriores
   * siguen imprimiendo el descuento total, con las mismas cuentas.
   */
  offerDiscountMinor?: string;
  offers?: { label: string; name: string; amountMinor: string }[];
  /** "Usted ahorró": ofertas + descuentos. */
  savingsMinor?: string;
  /**
   * Parte del descuento que viene de puntos canjeados (SISTEMA-129). Los
   * renderizadores anteriores lo siguen imprimiendo dentro de "Descuento".
   */
  pointsDiscountMinor?: string;
  /** Puntos de la operación: sumados, canjeados y saldo después (si se conoce). */
  points?: { earned: number; redeemed?: number; balance?: number };
  totalMinor: string;
  payments: { method: string; amountMinor: string }[];
  receivedMinor?: string;
  changeMinor?: string;
  balanceAfterMinor?: string | null;
  note?: string | null;
}
