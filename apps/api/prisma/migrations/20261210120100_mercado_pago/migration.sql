-- SISTEMA-136: cobro con QR de Mercado Pago en Ventas. Aditiva.

-- AlterTable
ALTER TABLE "Organization" ADD COLUMN     "mercadoPagoEnabled" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "CashPendingCollection" ADD COLUMN     "mercadoPagoMinor" BIGINT NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "MercadoPagoConexion" (
    "organizationId" UUID NOT NULL,
    "mpUserId" VARCHAR(40) NOT NULL,
    "nombre" VARCHAR(160),
    "encryptedAccessToken" TEXT,
    "encryptedRefreshToken" TEXT,
    "tokenExpiresAt" TIMESTAMPTZ(6),
    "estado" VARCHAR(20) NOT NULL DEFAULT 'ACTIVA',
    "esPrueba" BOOLEAN NOT NULL DEFAULT false,
    "renovandoHasta" TIMESTAMPTZ(6),
    "conectadaPorId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "MercadoPagoConexion_pkey" PRIMARY KEY ("organizationId")
);

-- CreateTable
CREATE TABLE "MercadoPagoAutorizacion" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "stateHash" VARCHAR(64) NOT NULL,
    "encryptedVerifier" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "usedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MercadoPagoAutorizacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MercadoPagoCaja" (
    "branchId" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "mpUserId" VARCHAR(40) NOT NULL,
    "storeId" VARCHAR(40) NOT NULL,
    "posId" VARCHAR(40),
    "posExternalId" VARCHAR(40) NOT NULL,
    "ubicacion" JSONB NOT NULL,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "MercadoPagoCaja_pkey" PRIMARY KEY ("branchId")
);

-- CreateTable
CREATE TABLE "MercadoPagoCobro" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "branchId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "requestId" UUID NOT NULL,
    "clientOperationId" UUID NOT NULL,
    "mpUserId" VARCHAR(40) NOT NULL,
    "posExternalId" VARCHAR(40) NOT NULL,
    "amountMinor" BIGINT NOT NULL,
    "estado" VARCHAR(20) NOT NULL DEFAULT 'CREANDO',
    "orderId" VARCHAR(64),
    "paymentId" VARCHAR(64),
    "qrData" TEXT,
    "medio" VARCHAR(40),
    "detalle" VARCHAR(300),
    "venta" JSONB NOT NULL,
    "saleId" UUID,
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "pagadoAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "MercadoPagoCobro_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MercadoPagoDevolucion" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "branchId" UUID NOT NULL,
    "cobroId" UUID NOT NULL,
    "saleId" UUID,
    "customerReturnId" UUID,
    "actorId" UUID NOT NULL,
    "amountMinor" BIGINT NOT NULL,
    "motivo" VARCHAR(300) NOT NULL,
    "estado" VARCHAR(20) NOT NULL DEFAULT 'PENDIENTE',
    "refundId" VARCHAR(64),
    "intentos" INTEGER NOT NULL DEFAULT 0,
    "proximoIntentoAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "detalle" VARCHAR(300),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "MercadoPagoDevolucion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MercadoPagoAutorizacion_stateHash_key" ON "MercadoPagoAutorizacion"("stateHash");

-- CreateIndex
CREATE INDEX "MercadoPagoAutorizacion_organizationId_idx" ON "MercadoPagoAutorizacion"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "MercadoPagoCaja_branchId_organizationId_key" ON "MercadoPagoCaja"("branchId", "organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "MercadoPagoCobro_orderId_key" ON "MercadoPagoCobro"("orderId");

-- CreateIndex
CREATE UNIQUE INDEX "MercadoPagoCobro_saleId_key" ON "MercadoPagoCobro"("saleId");

-- CreateIndex
CREATE INDEX "MercadoPagoCobro_organizationId_branchId_estado_createdAt_idx" ON "MercadoPagoCobro"("organizationId", "branchId", "estado", "createdAt");

-- CreateIndex
CREATE INDEX "MercadoPagoCobro_estado_createdAt_idx" ON "MercadoPagoCobro"("estado", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "MercadoPagoCobro_id_organizationId_key" ON "MercadoPagoCobro"("id", "organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "MercadoPagoCobro_saleId_organizationId_key" ON "MercadoPagoCobro"("saleId", "organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "MercadoPagoCobro_organizationId_requestId_key" ON "MercadoPagoCobro"("organizationId", "requestId");

-- CreateIndex
CREATE UNIQUE INDEX "MercadoPagoDevolucion_customerReturnId_key" ON "MercadoPagoDevolucion"("customerReturnId");

-- CreateIndex
CREATE INDEX "MercadoPagoDevolucion_cobroId_idx" ON "MercadoPagoDevolucion"("cobroId");

-- CreateIndex
CREATE INDEX "MercadoPagoDevolucion_estado_proximoIntentoAt_idx" ON "MercadoPagoDevolucion"("estado", "proximoIntentoAt");

-- CreateIndex
CREATE INDEX "MercadoPagoDevolucion_organizationId_branchId_estado_idx" ON "MercadoPagoDevolucion"("organizationId", "branchId", "estado");

-- AddForeignKey
ALTER TABLE "MercadoPagoConexion" ADD CONSTRAINT "MercadoPagoConexion_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MercadoPagoAutorizacion" ADD CONSTRAINT "MercadoPagoAutorizacion_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MercadoPagoCaja" ADD CONSTRAINT "MercadoPagoCaja_branchId_organizationId_fkey" FOREIGN KEY ("branchId", "organizationId") REFERENCES "Branch"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MercadoPagoCobro" ADD CONSTRAINT "MercadoPagoCobro_branchId_organizationId_fkey" FOREIGN KEY ("branchId", "organizationId") REFERENCES "Branch"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MercadoPagoCobro" ADD CONSTRAINT "MercadoPagoCobro_saleId_organizationId_fkey" FOREIGN KEY ("saleId", "organizationId") REFERENCES "Sale"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MercadoPagoDevolucion" ADD CONSTRAINT "MercadoPagoDevolucion_cobroId_organizationId_fkey" FOREIGN KEY ("cobroId", "organizationId") REFERENCES "MercadoPagoCobro"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Una venta tiene a lo sumo un cobro vivo: si la PC reintenta no se cobra dos veces.
CREATE UNIQUE INDEX "MercadoPagoCobro_venta_viva_key" ON "MercadoPagoCobro"("organizationId", "clientOperationId") WHERE "estado" IN ('CREANDO', 'PENDIENTE', 'PAGADO');

ALTER TABLE "MercadoPagoCobro" ADD CONSTRAINT "MercadoPagoCobro_importe_check" CHECK ("amountMinor" > 0);
ALTER TABLE "MercadoPagoDevolucion" ADD CONSTRAINT "MercadoPagoDevolucion_importe_check" CHECK ("amountMinor" > 0);
