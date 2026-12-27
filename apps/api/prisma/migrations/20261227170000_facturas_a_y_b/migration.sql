-- SISTEMA-207: facturas A y B de una responsable inscripta, con su IVA, y
-- comprobantes que incluyen servicios.

-- IVA con el que se vendió cada renglón: si después cambia el del producto, ni
-- la factura ni sus notas cambian. Las ventas anteriores quedan sin el dato.
ALTER TABLE "SaleItem"
  ADD COLUMN "vatRate" "AlicuotaIva",
  ADD COLUMN "isService" BOOLEAN NOT NULL DEFAULT false;
-- Lo que sale del catálogo es siempre un producto.
ALTER TABLE "SaleItem" ADD CONSTRAINT "SaleItem_service_check"
  CHECK (NOT "isService" OR "productId" IS NULL);

-- Cuándo la empresa inscripta confirmó el IVA de sus productos.
ALTER TABLE "Organization" ADD COLUMN "vatConfirmedAt" TIMESTAMPTZ(6);

ALTER TABLE "FiscalDocument"
  ADD COLUMN "netMinor" BIGINT,
  ADD COLUMN "vatMinor" BIGINT,
  ADD COLUMN "exemptMinor" BIGINT,
  ADD COLUMN "vatDetail" JSONB,
  ADD COLUMN "concept" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "serviceDate" VARCHAR(8);

ALTER TABLE "FiscalDocument" DROP CONSTRAINT "FiscalDocument_kind_voucher_check";
ALTER TABLE "FiscalDocument" ADD CONSTRAINT "FiscalDocument_kind_voucher_check" CHECK (
  ("kind" = 'INVOICE' AND "voucherType" IN (1, 6, 11, 51) AND "originalId" IS NULL)
  OR ("kind" = 'CREDIT_NOTE' AND "voucherType" IN (3, 8, 13, 53) AND "originalId" IS NOT NULL)
);

-- La C no lleva IVA. En la A y la B, neto + IVA + exento es el total.
ALTER TABLE "FiscalDocument" ADD CONSTRAINT "FiscalDocument_iva_check" CHECK (
  CASE WHEN "voucherType" IN (11, 13)
    THEN num_nonnulls("netMinor", "vatMinor", "exemptMinor", "vatDetail") = 0
    ELSE num_nonnulls("netMinor", "vatMinor", "exemptMinor", "vatDetail") = 4
      AND "netMinor" >= 0 AND "vatMinor" >= 0 AND "exemptMinor" >= 0
      AND "netMinor" + "vatMinor" + "exemptMinor" = "totalMinor"
  END
);

-- 1 productos, 2 servicios, 3 las dos cosas. Con servicios ARCA pide su fecha.
ALTER TABLE "FiscalDocument" ADD CONSTRAINT "FiscalDocument_concept_check" CHECK (
  "concept" IN (1, 2, 3)
  AND ("concept" = 1) = ("serviceDate" IS NULL)
  AND ("serviceDate" IS NULL OR "serviceDate" ~ '^[0-9]{8}$')
);
