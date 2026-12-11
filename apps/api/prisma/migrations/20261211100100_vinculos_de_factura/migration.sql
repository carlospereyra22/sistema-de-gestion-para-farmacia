-- SISTEMA-137 (de DRO-48 de la drogueria): lo que se aprende al vincular a mano un renglon de una factura de
-- compra (codigo o descripcion del proveedor -> producto).
-- CreateTable
CREATE TABLE "PurchaseProductAlias" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "scope" VARCHAR(40) NOT NULL,
    "kind" VARCHAR(10) NOT NULL,
    "key" VARCHAR(400) NOT NULL,
    "productId" UUID NOT NULL,
    "uses" INTEGER NOT NULL DEFAULT 1,
    "createdById" UUID,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "PurchaseProductAlias_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PurchaseProductAlias_organizationId_productId_idx" ON "PurchaseProductAlias"("organizationId", "productId");

-- CreateIndex
CREATE UNIQUE INDEX "PurchaseProductAlias_organizationId_scope_kind_key_key" ON "PurchaseProductAlias"("organizationId", "scope", "kind", "key");

-- AddForeignKey
ALTER TABLE "PurchaseProductAlias" ADD CONSTRAINT "PurchaseProductAlias_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseProductAlias" ADD CONSTRAINT "PurchaseProductAlias_productId_organizationId_fkey" FOREIGN KEY ("productId", "organizationId") REFERENCES "Product"("id", "organizationId") ON DELETE CASCADE ON UPDATE CASCADE;

