/** Options belong to one sale, never to the customer's account or tax profile. */
export type SaleFiscalOptions = {
  recipient: "FINAL_CONSUMER" | "CUSTOMER";
  /**
   * La factura que vio la cajera (1 A, 6 B, 11 C, 51 A con retención). La decide
   * el servidor: si no coincide, no emite otra sin avisar (SISTEMA-207).
   */
  voucherType?: number;
  consumerName?: string;
  consumerDocument?: string;
};

export type SaleFiscalCapabilities = {
  environment: "HOMOLOGATION" | "PRODUCTION";
  /** Lo que la empresa puede emitir hoy. Vacío si no puede facturar. */
  voucherTypes: { code: number; label: string }[];
  /** De esto y del cliente sale la letra de cada factura. */
  emisor?: { condicionIva: string; aConRetencion: boolean };
  /** Punto de venta de la sucursal. */
  point?: number;
  /** La sucursal eligió que cada cobro arranque en Factura. */
  facturaPorDefecto?: boolean;
  reason: string | null;
};

/** La factura que se pide al entregar un pedido; sin ella, comprobante interno. */
export type FacturaDelPedido = {
  environment: SaleFiscalCapabilities["environment"];
  options: SaleFiscalOptions;
};

/** Con qué se puede facturar un pedido y a quién (SISTEMA-207). */
export type FacturacionDelPedido = {
  capabilities: SaleFiscalCapabilities;
  cliente: {
    id: string;
    name: string;
    document: string | null;
    billingName: string | null;
    billingTaxId: string | null;
    billingVatCondition: string | null;
    billingAddress: string | null;
    billingCity: string | null;
    billingProvince: string | null;
  };
  /** Lo que se cobre todavía no entra a una caja: la factura lo espera. */
  esperaCaja: boolean;
};
