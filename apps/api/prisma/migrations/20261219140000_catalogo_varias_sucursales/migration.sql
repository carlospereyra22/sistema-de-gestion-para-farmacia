-- Catálogo online con varias sucursales (SISTEMA-173): ubicación de cada
-- sucursal, sucursales del catálogo con retiro/envío/radio, punto de entrega del
-- pedido, lo último que eligió el cliente y una conversación por sucursal.

-- AlterTable
ALTER TABLE "Branch" ADD COLUMN     "latitude" DECIMAL(9,6),
ADD COLUMN     "longitude" DECIMAL(9,6);

-- Las dos coordenadas o ninguna, dentro del rango.
ALTER TABLE "Branch" ADD CONSTRAINT "Branch_ubicacion_check" CHECK (
  ("latitude" IS NULL AND "longitude" IS NULL)
  OR ("latitude" BETWEEN -90 AND 90 AND "longitude" BETWEEN -180 AND 180)
);

-- AlterTable
ALTER TABLE "CatalogSettings" ADD COLUMN     "branchMode" VARCHAR(10) NOT NULL DEFAULT 'UNICA';
ALTER TABLE "CatalogSettings" ADD CONSTRAINT "CatalogSettings_branchMode_check" CHECK ("branchMode" IN ('UNICA', 'VARIAS'));

-- AlterTable
ALTER TABLE "CatalogPortalUser" ADD COLUMN     "deliveryAddress" VARCHAR(200),
ADD COLUMN     "deliveryLatitude" DECIMAL(9,6),
ADD COLUMN     "deliveryLongitude" DECIMAL(9,6),
ADD COLUMN     "deliveryMode" VARCHAR(10),
ADD COLUMN     "preferredBranchId" UUID;

-- AlterTable
ALTER TABLE "CatalogOrder" ADD COLUMN     "deliveryLatitude" DECIMAL(9,6),
ADD COLUMN     "deliveryLongitude" DECIMAL(9,6);

-- CreateTable
CREATE TABLE "CatalogBranch" (
    "branchId" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "pickupEnabled" BOOLEAN NOT NULL DEFAULT true,
    "deliveryEnabled" BOOLEAN NOT NULL DEFAULT false,
    "deliveryRadiusKm" DECIMAL(5,1),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "CatalogBranch_pkey" PRIMARY KEY ("branchId","organizationId"),
    CONSTRAINT "CatalogBranch_radio_check" CHECK ("deliveryRadiusKm" IS NULL OR "deliveryRadiusKm" > 0)
);

-- CreateIndex
CREATE INDEX "CatalogBranch_organizationId_idx" ON "CatalogBranch"("organizationId");

-- AddForeignKey
ALTER TABLE "CatalogBranch" ADD CONSTRAINT "CatalogBranch_branchId_organizationId_fkey" FOREIGN KEY ("branchId", "organizationId") REFERENCES "Branch"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- La sucursal actual de cada catálogo queda en el catálogo, con su retiro y su envío.
INSERT INTO "CatalogBranch" ("branchId", "organizationId", "enabled", "pickupEnabled", "deliveryEnabled", "updatedAt")
SELECT "branchId", "organizationId", true, "pickupEnabled", "deliveryEnabled", now()
FROM "CatalogSettings"
ON CONFLICT DO NOTHING;

-- Conversaciones: las que ya existen quedan en la sucursal actual del catálogo
-- (o, si la farmacia no tiene catálogo configurado, en su primera sucursal).
ALTER TABLE "CatalogChat" ADD COLUMN     "branchId" UUID;

UPDATE "CatalogChat" c
SET "branchId" = COALESCE(
  (SELECT s."branchId" FROM "CatalogSettings" s WHERE s."organizationId" = c."organizationId"),
  (SELECT b."id" FROM "Branch" b WHERE b."organizationId" = c."organizationId" ORDER BY b."createdAt" ASC LIMIT 1)
);

ALTER TABLE "CatalogChat" ALTER COLUMN "branchId" SET NOT NULL;

-- DropIndex
DROP INDEX "CatalogChat_organizationId_customerId_key";

-- CreateIndex
CREATE INDEX "CatalogChat_organizationId_branchId_lastMessageAt_idx" ON "CatalogChat"("organizationId", "branchId", "lastMessageAt");

-- CreateIndex
CREATE UNIQUE INDEX "CatalogChat_organizationId_customerId_branchId_key" ON "CatalogChat"("organizationId", "customerId", "branchId");

-- AddForeignKey
ALTER TABLE "CatalogChat" ADD CONSTRAINT "CatalogChat_branchId_organizationId_fkey" FOREIGN KEY ("branchId", "organizationId") REFERENCES "Branch"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;
