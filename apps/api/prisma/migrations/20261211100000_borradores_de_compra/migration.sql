-- SISTEMA-137 (de DRO-48 de la drogueria): borradores de compra guardados en el servidor. Cada usuario tiene
-- los suyos por sucursal y vencen a los 7 dias de la ultima modificacion.
-- CreateTable
CREATE TABLE "PurchaseDraft" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "branchId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "operationId" UUID NOT NULL,
    "supplierId" UUID,
    "content" JSONB NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "PurchaseDraft_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PurchaseDraft_organizationId_branchId_userId_updatedAt_idx" ON "PurchaseDraft"("organizationId", "branchId", "userId", "updatedAt");

-- CreateIndex
CREATE INDEX "PurchaseDraft_expiresAt_idx" ON "PurchaseDraft"("expiresAt");

-- AddForeignKey
ALTER TABLE "PurchaseDraft" ADD CONSTRAINT "PurchaseDraft_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseDraft" ADD CONSTRAINT "PurchaseDraft_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseDraft" ADD CONSTRAINT "PurchaseDraft_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

