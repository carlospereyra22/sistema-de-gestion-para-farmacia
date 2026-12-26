-- Transferencias entre empresas del mismo dueño (SISTEMA-203). Sólo agrega: las
-- transferencias que ya existen quedan igual, dentro de su empresa.
ALTER TABLE "Transfer"
  ADD COLUMN "destinationOrganizationId" UUID,
  ADD COLUMN "comprobante" VARCHAR(60),
  ADD COLUMN "dispatchedAt" TIMESTAMPTZ(6),
  ADD COLUMN "receivedAt" TIMESTAMPTZ(6),
  ADD COLUMN "cancelledAt" TIMESTAMPTZ(6),
  ADD COLUMN "cancelReason" VARCHAR(300);

ALTER TABLE "TransferItem"
  ADD COLUMN "unitCostMinor" BIGINT,
  ADD COLUMN "destinationProductId" UUID;

ALTER TABLE "Transfer"
  ADD CONSTRAINT "Transfer_destinationOrganizationId_fkey" FOREIGN KEY ("destinationOrganizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  -- Vacía cuando es la misma: hay una sola forma de decirlo.
  ADD CONSTRAINT "Transfer_otra_empresa_check" CHECK ("destinationOrganizationId" <> "organizationId");

ALTER TABLE "TransferItem"
  ADD CONSTRAINT "TransferItem_unitCostMinor_check" CHECK ("unitCostMinor" >= 0);

CREATE INDEX "Transfer_destinationOrganizationId_destinationBranchId_stat_idx" ON "Transfer"("destinationOrganizationId", "destinationBranchId", "status");
CREATE INDEX "TransferItem_productId_idx" ON "TransferItem"("productId");
CREATE INDEX "TransferItem_destinationProductId_idx" ON "TransferItem"("destinationProductId");
