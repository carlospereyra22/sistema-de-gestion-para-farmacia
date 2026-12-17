-- Precios para revisar (SISTEMA-161, traído de DRO-8 de la droguería): compras
-- más caras de productos sin precio automático que esperan que alguien decida.
-- Sólo agrega.

-- CreateEnum
CREATE TYPE "MotivoPrecioRevisar" AS ENUM ('COSTO');

-- CreateEnum
CREATE TYPE "ResolucionPrecioRevisar" AS ENUM ('AJUSTADO', 'A_MANO', 'SIN_CAMBIO');

-- CreateTable
CREATE TABLE "PrecioParaRevisar" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "motivo" "MotivoPrecioRevisar" NOT NULL,
    "anteriorMinor" BIGINT NOT NULL,
    "nuevoMinor" BIGINT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    "resolucion" "ResolucionPrecioRevisar",
    "resueltoAt" TIMESTAMPTZ(6),
    "resueltoPorId" UUID,

    CONSTRAINT "PrecioParaRevisar_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PrecioParaRevisar_importes_check" CHECK ("anteriorMinor" >= 0 AND "nuevoMinor" >= 0),
    -- Resuelto = con resolución y fecha; abierto = sin ninguna de las dos.
    CONSTRAINT "PrecioParaRevisar_resolucion_check" CHECK (("resolucion" IS NULL) = ("resueltoAt" IS NULL))
);

-- CreateIndex
CREATE INDEX "PrecioParaRevisar_organizationId_resueltoAt_idx" ON "PrecioParaRevisar"("organizationId", "resueltoAt");

-- CreateIndex
CREATE INDEX "PrecioParaRevisar_productId_idx" ON "PrecioParaRevisar"("productId");

-- Un solo renglón abierto por producto y motivo: un cambio nuevo actualiza el
-- "después" del abierto (INSERT ... ON CONFLICT en catalog/precios-para-revisar.ts).
CREATE UNIQUE INDEX "PrecioParaRevisar_abierto_key" ON "PrecioParaRevisar"("organizationId", "productId", "motivo") WHERE "resueltoAt" IS NULL;

-- AddForeignKey
ALTER TABLE "PrecioParaRevisar" ADD CONSTRAINT "PrecioParaRevisar_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrecioParaRevisar" ADD CONSTRAINT "PrecioParaRevisar_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
