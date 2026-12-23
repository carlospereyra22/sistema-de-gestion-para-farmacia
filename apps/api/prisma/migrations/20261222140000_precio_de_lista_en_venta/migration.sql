-- Precio de lista del renglón cuando la cajera lo cambió en la venta
-- (SISTEMA-184): el ticket muestra la rebaja como descuento. Null: se vendió al
-- precio de lista, o es una venta anterior (no se completa el historial).
ALTER TABLE "SaleItem" ADD COLUMN "listUnitPriceMinor" BIGINT;
ALTER TABLE "SaleItem" ADD CONSTRAINT "SaleItem_listUnitPriceMinor_check"
  CHECK ("listUnitPriceMinor" IS NULL OR "listUnitPriceMinor" >= 0);
