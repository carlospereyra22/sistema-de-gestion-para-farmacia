-- SISTEMA-182: con el efectivo prendido, en qué entregas vale (envío y retiro).
-- Las dos arrancan prendidas: los catálogos que ya aceptan efectivo siguen igual.
ALTER TABLE "CatalogSettings"
ADD COLUMN     "cashDeliveryEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "cashPickupEnabled" BOOLEAN NOT NULL DEFAULT true;
