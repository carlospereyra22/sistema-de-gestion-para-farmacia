-- SISTEMA-207: nota de débito. Se registra como una venta más, ligada a la que
-- corrige: así la caja, la cuenta corriente y los reportes la suman solos.
ALTER TABLE "Sale" ADD COLUMN "debitNoteOfId" UUID;
ALTER TABLE "Sale" ADD CONSTRAINT "Sale_debitNoteOfId_organizationId_fkey"
  FOREIGN KEY ("debitNoteOfId", "organizationId") REFERENCES "Sale"("id", "organizationId")
  ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "Sale_debitNoteOfId_idx" ON "Sale"("debitNoteOfId");
-- Siempre va a ARCA y nunca corrige a la misma venta.
ALTER TABLE "Sale" ADD CONSTRAINT "Sale_debit_note_check" CHECK (
  "debitNoteOfId" IS NULL OR ("debitNoteOfId" <> "id" AND "documentType" = 'INVOICE')
);

ALTER TABLE "FiscalDocument" DROP CONSTRAINT "FiscalDocument_kind_check";
ALTER TABLE "FiscalDocument" ADD CONSTRAINT "FiscalDocument_kind_check"
  CHECK ("kind" IN ('INVOICE', 'DEBIT_NOTE', 'CREDIT_NOTE'));

-- La de débito va un código después de su factura; la de crédito, dos.
ALTER TABLE "FiscalDocument" DROP CONSTRAINT "FiscalDocument_kind_voucher_check";
ALTER TABLE "FiscalDocument" ADD CONSTRAINT "FiscalDocument_kind_voucher_check" CHECK (
  ("kind" = 'INVOICE' AND "voucherType" IN (1, 6, 11, 51) AND "originalId" IS NULL)
  OR ("kind" = 'DEBIT_NOTE' AND "voucherType" IN (2, 7, 12, 52) AND "originalId" IS NOT NULL)
  OR ("kind" = 'CREDIT_NOTE' AND "voucherType" IN (3, 8, 13, 53) AND "originalId" IS NOT NULL)
);

-- Los tres comprobantes C van sin IVA.
ALTER TABLE "FiscalDocument" DROP CONSTRAINT "FiscalDocument_iva_check";
ALTER TABLE "FiscalDocument" ADD CONSTRAINT "FiscalDocument_iva_check" CHECK (
  CASE WHEN "voucherType" IN (11, 12, 13)
    THEN num_nonnulls("netMinor", "vatMinor", "exemptMinor", "vatDetail") = 0
    ELSE num_nonnulls("netMinor", "vatMinor", "exemptMinor", "vatDetail") = 4
      AND "netMinor" >= 0 AND "vatMinor" >= 0 AND "exemptMinor" >= 0
      AND "netMinor" + "vatMinor" + "exemptMinor" = "totalMinor"
  END
);

-- Un solo comprobante por venta: la factura o, en una nota de débito, la nota.
DROP INDEX "FiscalDocument_one_invoice";
CREATE UNIQUE INDEX "FiscalDocument_one_invoice" ON "FiscalDocument"("sourceSaleId")
  WHERE "kind" IN ('INVOICE', 'DEBIT_NOTE');
