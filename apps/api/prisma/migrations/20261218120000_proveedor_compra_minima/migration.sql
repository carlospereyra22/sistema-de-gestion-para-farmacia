-- Compra mínima del proveedor, en centavos (SISTEMA-164). Nulo: no tiene. Aditiva.
ALTER TABLE "Supplier" ADD COLUMN "minimumPurchaseMinor" BIGINT;
ALTER TABLE "Supplier" ADD CONSTRAINT "Supplier_minimumPurchaseMinor_check"
  CHECK ("minimumPurchaseMinor" IS NULL OR ("minimumPurchaseMinor" > 0 AND "minimumPurchaseMinor" <= 99999999999999));
