-- Seguimientos de clientes (SISTEMA-163): un producto que el cliente toma
-- cada tantos días (un tratamiento). Sólo agrega una tabla.
CREATE TABLE "CustomerFollowUp" (
  "id" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "customerId" UUID NOT NULL,
  "productId" UUID NOT NULL,
  "everyDays" INTEGER NOT NULL,
  "quantity" INTEGER NOT NULL DEFAULT 1,
  "startsOn" DATE NOT NULL,
  "endsOn" DATE,
  "notes" VARCHAR(300),
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdById" UUID NOT NULL,
  "createdByName" VARCHAR(160) NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL,
  "endedAt" TIMESTAMPTZ(6),
  "endedById" UUID,
  CONSTRAINT "CustomerFollowUp_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CustomerFollowUp_everyDays_check" CHECK ("everyDays" BETWEEN 1 AND 365),
  CONSTRAINT "CustomerFollowUp_quantity_check" CHECK ("quantity" BETWEEN 1 AND 999),
  CONSTRAINT "CustomerFollowUp_dates_check" CHECK ("endsOn" IS NULL OR "endsOn" >= "startsOn"),
  CONSTRAINT "CustomerFollowUp_ended_check" CHECK (
    ("active" AND "endedAt" IS NULL AND "endedById" IS NULL)
    OR (NOT "active" AND "endedAt" IS NOT NULL AND "endedById" IS NOT NULL)
  ),
  CONSTRAINT "CustomerFollowUp_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "CustomerFollowUp_productId_organizationId_fkey" FOREIGN KEY ("productId", "organizationId") REFERENCES "Product"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "CustomerFollowUp_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT,
  CONSTRAINT "CustomerFollowUp_endedById_fkey" FOREIGN KEY ("endedById") REFERENCES "User"("id") ON DELETE RESTRICT
);
CREATE INDEX "CustomerFollowUp_organizationId_customerId_idx" ON "CustomerFollowUp"("organizationId", "customerId");
-- Un solo seguimiento activo por cliente y producto.
CREATE UNIQUE INDEX "CustomerFollowUp_activo_unico" ON "CustomerFollowUp"("customerId", "productId") WHERE "active";
