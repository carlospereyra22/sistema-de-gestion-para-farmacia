-- Puntos de clientes (SISTEMA-129): el superadmin habilita el módulo, la
-- farmacia lo configura (una fila por organización, vale para todas las
-- sucursales) y cada cliente tiene un libro de movimientos. Ver docs/PUNTOS.md.
CREATE TYPE "PointsEarnMode" AS ENUM ('PERCENT', 'PER_AMOUNT');

CREATE TYPE "PointsMovementType" AS ENUM ('EARN', 'REDEEM', 'REVERSAL', 'EXPIRE', 'ADJUSTMENT');

CREATE TYPE "PointsChannel" AS ENUM ('POS', 'CATALOG');

ALTER TABLE "Organization" ADD COLUMN "pointsEnabled" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "Sale" ADD COLUMN "pointsEarned" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "pointsRedeemed" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "pointsDiscountMinor" BIGINT NOT NULL DEFAULT 0,
ADD COLUMN "catalogOrderId" UUID;

CREATE UNIQUE INDEX "Sale_catalogOrderId_key" ON "Sale"("catalogOrderId");

ALTER TABLE "Sale" ADD CONSTRAINT "Sale_points_check"
  CHECK ("pointsEarned" >= 0 AND "pointsRedeemed" >= 0 AND "pointsDiscountMinor" >= 0);

ALTER TABLE "SaleItem" ADD COLUMN "pointsDiscountMinor" BIGINT NOT NULL DEFAULT 0;

ALTER TABLE "SaleItem" ADD CONSTRAINT "SaleItem_pointsDiscountMinor_check"
  CHECK ("pointsDiscountMinor" >= 0 AND "pointsDiscountMinor" <= "discountMinor");

ALTER TABLE "CatalogOrder" ADD COLUMN "pointsReserved" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "CatalogOrder" ADD CONSTRAINT "CatalogOrder_pointsReserved_check"
  CHECK ("pointsReserved" >= 0);

CREATE TABLE "PointsSettings" (
    "organizationId" UUID NOT NULL,
    "paused" BOOLEAN NOT NULL DEFAULT false,
    "posActive" BOOLEAN NOT NULL DEFAULT true,
    "catalogActive" BOOLEAN NOT NULL DEFAULT false,
    "earnMode" "PointsEarnMode" NOT NULL DEFAULT 'PERCENT',
    "earnPercentBps" INTEGER,
    "earnStepMinor" BIGINT,
    "pointValueMinor" BIGINT NOT NULL DEFAULT 100,
    "minRedeemPoints" INTEGER NOT NULL DEFAULT 0,
    "maxRedeemPercentBps" INTEGER NOT NULL DEFAULT 10000,
    "expiryMonths" INTEGER,
    "updatedById" UUID,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "PointsSettings_pkey" PRIMARY KEY ("organizationId")
);

ALTER TABLE "PointsSettings" ADD CONSTRAINT "PointsSettings_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Cada forma de sumar exige su parámetro, como las ofertas.
ALTER TABLE "PointsSettings" ADD CONSTRAINT "PointsSettings_earn_check"
  CHECK (
    ("earnMode" = 'PERCENT' AND "earnPercentBps" BETWEEN 1 AND 10000)
    OR ("earnMode" = 'PER_AMOUNT' AND "earnStepMinor" > 0)
  );

ALTER TABLE "PointsSettings" ADD CONSTRAINT "PointsSettings_redeem_check"
  CHECK (
    "pointValueMinor" > 0
    AND "minRedeemPoints" >= 0
    AND "maxRedeemPercentBps" BETWEEN 1 AND 10000
    AND ("expiryMonths" IS NULL OR "expiryMonths" BETWEEN 1 AND 120)
  );

CREATE TABLE "CustomerPointsMovement" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "customerId" UUID NOT NULL,
    "branchId" UUID,
    "type" "PointsMovementType" NOT NULL,
    "channel" "PointsChannel",
    "points" INTEGER NOT NULL,
    "remaining" INTEGER,
    "expiresAt" TIMESTAMPTZ(6),
    "saleId" UUID,
    "accountMovementId" UUID,
    "customerReturnId" UUID,
    "catalogOrderId" UUID,
    "note" VARCHAR(300),
    "actorId" UUID,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerPointsMovement_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CustomerPointsMovement_organizationId_customerId_createdAt_idx" ON "CustomerPointsMovement"("organizationId", "customerId", "createdAt");

CREATE INDEX "CustomerPointsMovement_saleId_idx" ON "CustomerPointsMovement"("saleId");

CREATE INDEX "CustomerPointsMovement_accountMovementId_idx" ON "CustomerPointsMovement"("accountMovementId");

ALTER TABLE "CustomerPointsMovement" ADD CONSTRAINT "CustomerPointsMovement_customerId_fkey"
  FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Los movimientos que suman son lotes (con lo que queda sin usar); los que
-- restan no.
ALTER TABLE "CustomerPointsMovement" ADD CONSTRAINT "CustomerPointsMovement_points_check"
  CHECK (
    ("points" > 0 AND "remaining" BETWEEN 0 AND "points")
    OR ("points" < 0 AND "remaining" IS NULL)
  );

-- Idempotencia: una venta suma y canjea una sola vez; un cobro suma una sola vez.
CREATE UNIQUE INDEX "CustomerPointsMovement_earn_sale_key" ON "CustomerPointsMovement"("saleId") WHERE "type" = 'EARN' AND "saleId" IS NOT NULL;

CREATE UNIQUE INDEX "CustomerPointsMovement_redeem_sale_key" ON "CustomerPointsMovement"("saleId") WHERE "type" = 'REDEEM' AND "saleId" IS NOT NULL;

CREATE UNIQUE INDEX "CustomerPointsMovement_earn_receipt_key" ON "CustomerPointsMovement"("accountMovementId") WHERE "type" = 'EARN' AND "accountMovementId" IS NOT NULL;

-- La tarea de vencimiento busca lotes con saldo y fecha.
CREATE INDEX "CustomerPointsMovement_expiry_idx" ON "CustomerPointsMovement"("expiresAt") WHERE "remaining" > 0 AND "expiresAt" IS NOT NULL;
