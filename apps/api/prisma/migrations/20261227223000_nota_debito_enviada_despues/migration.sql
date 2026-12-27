-- SISTEMA-207: una nota de débito interna también se puede mandar a ARCA
-- después, detrás de la factura de su venta. Las de crédito, no: salen siempre
-- en el momento.
ALTER TABLE "FiscalDocument" DROP CONSTRAINT "FiscalDocument_deferred_check";
ALTER TABLE "FiscalDocument" ADD CONSTRAINT "FiscalDocument_deferred_check" CHECK (
  "deferredReason" IS NULL
  OR ("kind" = 'INVOICE' AND "deferredReason" IN ('CAJA_CERRADA', 'COMPROBANTE_INTERNO'))
  OR ("kind" = 'DEBIT_NOTE' AND "deferredReason" = 'COMPROBANTE_INTERNO')
);
