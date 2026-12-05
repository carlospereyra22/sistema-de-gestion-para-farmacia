-- SISTEMA-133 (de DRO-34 de la droguería): módulo Productos del catálogo
-- (apagado al empezar), semáforo de stock y favoritos de cada usuario del portal.

-- AlterTable
ALTER TABLE "CatalogSettings" ADD COLUMN     "productListEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "stockLowMax" INTEGER NOT NULL DEFAULT 10,
ADD COLUMN     "stockMediumMax" INTEGER NOT NULL DEFAULT 50;

-- CreateTable
CREATE TABLE "CatalogFavorite" (
    "organizationId" UUID NOT NULL,
    "portalUserId" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CatalogFavorite_pkey" PRIMARY KEY ("portalUserId","productId")
);

-- CreateIndex
CREATE INDEX "CatalogFavorite_productId_idx" ON "CatalogFavorite"("productId");

-- AddForeignKey
ALTER TABLE "CatalogFavorite" ADD CONSTRAINT "CatalogFavorite_portalUserId_organizationId_fkey" FOREIGN KEY ("portalUserId", "organizationId") REFERENCES "CatalogPortalUser"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CatalogFavorite" ADD CONSTRAINT "CatalogFavorite_productId_organizationId_fkey" FOREIGN KEY ("productId", "organizationId") REFERENCES "Product"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Los cortes del semáforo: el bajo desde 1 unidad y el medio, mayor que el bajo.
ALTER TABLE "CatalogSettings" ADD CONSTRAINT "CatalogSettings_stock_cortes_check" CHECK ("stockLowMax" >= 1 AND "stockMediumMax" > "stockLowMax");
