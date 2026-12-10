-- SISTEMA-136: una nota de crédito también puede devolver por Mercado Pago, y un
-- cobro pendiente de caja no puede tener un importe de Mercado Pago negativo.
ALTER TABLE "CustomerReturn" DROP CONSTRAINT "CustomerReturn_nota_credito_check";
ALTER TABLE "CustomerReturn" ADD CONSTRAINT "CustomerReturn_nota_credito_check" CHECK (
  "creditKind" IS NULL OR (
    "creditKind" IN ('INTERNA', 'FACTURA')
    AND "requestId" IS NOT NULL
    AND "totalMinor" > 0
    AND "accountMinor" >= 0
    AND "refundMinor" >= 0
    AND "accountMinor" + "refundMinor" = "totalMinor"
    AND ("refundMinor" = 0 OR "refundMethod" IN ('CASH', 'CARD', 'TRANSFER', 'MERCADO_PAGO'))
    AND ("refundMethod" IS DISTINCT FROM 'CASH' OR "refundMinor" = 0 OR "cashSessionId" IS NOT NULL)
  )
);
ALTER TABLE "CashPendingCollection" ADD CONSTRAINT "CashPendingCollection_mercado_pago_check" CHECK ("mercadoPagoMinor" >= 0);
