-- Pedido mínimo propio de cada usuario del catálogo online (SISTEMA-125). Null =
-- usa el de la farmacia (CatalogSettings.minimumOrderMinor).
ALTER TABLE "CatalogPortalUser" ADD COLUMN "minimumOrderMinor" BIGINT;

ALTER TABLE "CatalogPortalUser" ADD CONSTRAINT "CatalogPortalUser_minimumOrderMinor_check"
  CHECK ("minimumOrderMinor" IS NULL OR "minimumOrderMinor" > 0);
