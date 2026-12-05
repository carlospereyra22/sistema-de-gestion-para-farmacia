-- Semáforo de stock con su propio interruptor (SISTEMA-133, pedido del
-- usuario): se puede mostrar el nivel de stock sin la lista de Productos.
ALTER TABLE "CatalogSettings" ADD COLUMN "stockLevelsEnabled" BOOLEAN NOT NULL DEFAULT false;

-- Quien ya tenía la lista prendida ya veía el semáforo: lo sigue viendo.
UPDATE "CatalogSettings" SET "stockLevelsEnabled" = true WHERE "productListEnabled";
