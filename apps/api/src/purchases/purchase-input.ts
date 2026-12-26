export type PurchaseLineInput = {
  productId: string;
  quantity: number;
  unitCostMinor: number;
  packFactor?: number;
};
export type PurchaseInput = {
  supplierId: string;
  clientOperationId?: string;
  reference?: string;
  notes?: string;
  orderedAt?: string;
  items: PurchaseLineInput[];
};
export type ReceiptLineInput = {
  itemId: string;
  quantity: number;
  lotNumber: string;
  expiresAt?: Date;
  /** Abrir cajas al recibir (SISTEMA-103): cuántas pasan al producto chico. */
  openBoxes?: number;
};
export type ReceiptInput = {
  /** `dues`: un vencimiento por plazo (SISTEMA-204); suman `amountMinor`. */
  debt?: {
    amountMinor: string;
    dueOn: string | null;
    dues?: { dueOn: string; amountMinor: string }[];
  };
  operationId: string;
  notes?: string;
  items: ReceiptLineInput[];
  /** Recepción hecha sin conexión: cuándo pasó de verdad (SISTEMA-69). */
  occurredAt?: Date;
  /**
   * Fecha de la factura o remito (AAAA-MM-DD, SISTEMA-163): desde ahí cuenta
   * el plazo de la deuda. Sin ella, el día en que llegó.
   */
  issuedOn?: string;
};
export type DirectPurchaseInput = PurchaseInput & {
  debt?: ReceiptInput["debt"];
  clientOperationId: string;
  /** Compra directa hecha sin conexión: cuándo se recibió (SISTEMA-69). */
  occurredAt?: Date;
  receipts: {
    productId: string;
    quantity: number;
    lotNumber: string;
    expiresAt?: Date;
    openBoxes?: number;
  }[];
};

/** Operación de Compras hecha sin conexión (SISTEMA-69). */
export type OperacionCompraSinConexion =
  | { tipo: "PEDIDO"; occurredAt: string; cuerpo: PurchaseInput }
  | { tipo: "DIRECTA"; occurredAt: string; cuerpo: DirectPurchaseInput }
  | {
      tipo: "RECEPCION";
      occurredAt: string;
      purchaseId: string;
      cuerpo: ReceiptInput;
    };
