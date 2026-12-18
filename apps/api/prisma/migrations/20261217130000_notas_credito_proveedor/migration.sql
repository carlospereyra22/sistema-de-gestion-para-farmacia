-- Notas de crédito de proveedores sobre una deuda (SISTEMA-163). Aditiva.
CREATE TABLE "SupplierCreditNote" (
  "id" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "branchId" UUID NOT NULL,
  "invoiceId" UUID NOT NULL,
  "operationId" UUID NOT NULL,
  "requestHash" VARCHAR(64) NOT NULL,
  "status" VARCHAR(10) NOT NULL,
  "reason" VARCHAR(12) NOT NULL,
  "appliesToBalance" BOOLEAN NOT NULL DEFAULT true,
  "amountMinor" BIGINT NOT NULL,
  "pointOfSale" VARCHAR(10),
  "documentNumber" VARCHAR(60),
  "issuedOn" DATE,
  "notes" VARCHAR(500),
  "createdById" UUID NOT NULL,
  "createdByName" VARCHAR(160) NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "receivedAt" TIMESTAMPTZ(6),
  "receivedById" UUID,
  "receivedByName" VARCHAR(160),
  "voidedAt" TIMESTAMPTZ(6),
  "voidedById" UUID,
  "voidedByName" VARCHAR(160),
  "voidReason" VARCHAR(300),
  CONSTRAINT "SupplierCreditNote_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SupplierCreditNote_status_check" CHECK ("status" IN ('EXPECTED', 'RECEIVED')),
  CONSTRAINT "SupplierCreditNote_reason_check" CHECK ("reason" IN ('MISSING', 'RETURN', 'DISCOUNT', 'PRICE', 'OTHER')),
  CONSTRAINT "SupplierCreditNote_amount_check" CHECK ("amountMinor" > 0 AND "amountMinor" <= 99999999999999),
  -- Recibida = con fecha y con quién la cargó.
  CONSTRAINT "SupplierCreditNote_received_check" CHECK (
    "status" = 'EXPECTED' OR ("issuedOn" IS NOT NULL AND "receivedAt" IS NOT NULL AND "receivedById" IS NOT NULL)
  ),
  CONSTRAINT "SupplierCreditNote_void_check" CHECK (
    ("voidedAt" IS NULL AND "voidedById" IS NULL AND "voidReason" IS NULL)
    OR ("voidedAt" IS NOT NULL AND "voidedById" IS NOT NULL AND length(trim("voidReason")) >= 3)
  ),
  CONSTRAINT "SupplierCreditNote_invoiceId_organizationId_branchId_fkey" FOREIGN KEY ("invoiceId", "organizationId", "branchId") REFERENCES "SupplierPayableInvoice"("id", "organizationId", "branchId") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "SupplierCreditNote_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT,
  CONSTRAINT "SupplierCreditNote_receivedById_fkey" FOREIGN KEY ("receivedById") REFERENCES "User"("id") ON DELETE RESTRICT,
  CONSTRAINT "SupplierCreditNote_voidedById_fkey" FOREIGN KEY ("voidedById") REFERENCES "User"("id") ON DELETE RESTRICT
);
CREATE UNIQUE INDEX "SupplierCreditNote_organizationId_operationId_key" ON "SupplierCreditNote"("organizationId", "operationId");
CREATE INDEX "SupplierCreditNote_invoiceId_idx" ON "SupplierCreditNote"("invoiceId");

CREATE TABLE "SupplierCreditNoteItem" (
  "id" UUID NOT NULL,
  "creditNoteId" UUID NOT NULL,
  "productId" UUID,
  "productName" VARCHAR(240) NOT NULL,
  "quantity" INTEGER NOT NULL,
  "unitCostMinor" BIGINT NOT NULL,
  CONSTRAINT "SupplierCreditNoteItem_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SupplierCreditNoteItem_quantity_check" CHECK ("quantity" > 0),
  CONSTRAINT "SupplierCreditNoteItem_cost_check" CHECK ("unitCostMinor" >= 0),
  CONSTRAINT "SupplierCreditNoteItem_creditNoteId_fkey" FOREIGN KEY ("creditNoteId") REFERENCES "SupplierCreditNote"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "SupplierCreditNoteItem_creditNoteId_idx" ON "SupplierCreditNoteItem"("creditNoteId");
