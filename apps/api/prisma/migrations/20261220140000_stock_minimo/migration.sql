-- Mínimos para volver a pedir (SISTEMA-178), por sucursal. Stock bajo deja de
-- ser 5 unidades fijas: cada sucursal tiene un mínimo general (null = 5, el de
-- siempre, así nada cambia hasta que alguien lo configure) y reglas por
-- producto, laboratorio o categoría. Gana la más específica: producto,
-- laboratorio, categoría (la más cercana hacia arriba) y el general.
-- Es configuración, no historial: las reglas se borran con su destino.

ALTER TABLE "Branch" ADD COLUMN     "stockMinimo" INTEGER;

-- CreateTable
CREATE TABLE "StockMinimo" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "branchId" UUID NOT NULL,
    "productId" UUID,
    "laboratoryId" UUID,
    "categoryId" UUID,
    "minimo" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "StockMinimo_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StockMinimo_organizationId_branchId_idx" ON "StockMinimo"("organizationId", "branchId");

-- CreateIndex
CREATE UNIQUE INDEX "StockMinimo_branchId_productId_key" ON "StockMinimo"("branchId", "productId");

-- CreateIndex
CREATE UNIQUE INDEX "StockMinimo_branchId_laboratoryId_key" ON "StockMinimo"("branchId", "laboratoryId");

-- CreateIndex
CREATE UNIQUE INDEX "StockMinimo_branchId_categoryId_key" ON "StockMinimo"("branchId", "categoryId");

-- AddForeignKey
ALTER TABLE "StockMinimo" ADD CONSTRAINT "StockMinimo_branchId_organizationId_fkey" FOREIGN KEY ("branchId", "organizationId") REFERENCES "Branch"("id", "organizationId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMinimo" ADD CONSTRAINT "StockMinimo_productId_organizationId_fkey" FOREIGN KEY ("productId", "organizationId") REFERENCES "Product"("id", "organizationId") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "StockMinimo" ADD CONSTRAINT "StockMinimo_laboratoryId_organizationId_fkey" FOREIGN KEY ("laboratoryId", "organizationId") REFERENCES "Laboratory"("id", "organizationId") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "StockMinimo" ADD CONSTRAINT "StockMinimo_categoryId_organizationId_fkey" FOREIGN KEY ("categoryId", "organizationId") REFERENCES "Category"("id", "organizationId") ON DELETE CASCADE ON UPDATE NO ACTION;


-- Cada regla apunta a una sola cosa: un producto, un laboratorio o una categoría.
ALTER TABLE "StockMinimo" ADD CONSTRAINT "StockMinimo_un_destino_check"
  CHECK (num_nonnulls("productId", "laboratoryId", "categoryId") = 1);

-- Unidades enteras y razonables; 0 = no avisar nunca de ese producto.
ALTER TABLE "StockMinimo" ADD CONSTRAINT "StockMinimo_minimo_check"
  CHECK ("minimo" >= 0 AND "minimo" <= 100000);
ALTER TABLE "Branch" ADD CONSTRAINT "Branch_stockMinimo_check"
  CHECK ("stockMinimo" IS NULL OR ("stockMinimo" >= 0 AND "stockMinimo" <= 100000));
