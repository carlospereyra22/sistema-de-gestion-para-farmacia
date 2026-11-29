-- Pedido mínimo del catálogo online (SISTEMA-124, viene de DRO-25 de la
-- droguería), en centavos y sobre el total a pagar. Null = sin mínimo.
ALTER TABLE "CatalogSettings" ADD COLUMN "minimumOrderMinor" BIGINT;

ALTER TABLE "CatalogSettings" ADD CONSTRAINT "CatalogSettings_minimumOrderMinor_check"
  CHECK ("minimumOrderMinor" IS NULL OR "minimumOrderMinor" > 0);
