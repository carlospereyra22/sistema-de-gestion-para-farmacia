-- Liquidación de cada cobro de Mercado Pago (SISTEMA-179): lo que informa el
-- pago (comisión, costo de cuotas sin interés, retenciones, neto y cuándo se
-- libera). Lo completa solo el worker; Tesorería y Contabilidad lo usan para
-- descontar los costos de la cuenta Mercado Pago. Aditiva.

-- CreateTable
CREATE TABLE "MercadoPagoLiquidacion" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "origen" VARCHAR(10) NOT NULL,
    "cobroId" UUID NOT NULL,
    "paymentId" VARCHAR(40) NOT NULL,
    "mpUserId" VARCHAR(40) NOT NULL,
    "saleId" UUID,
    "medio" VARCHAR(40),
    "tipoMedio" VARCHAR(30),
    "cuotas" INTEGER,
    "cobradoMinor" BIGINT NOT NULL,
    "pagadoMinor" BIGINT NOT NULL,
    "comisionMinor" BIGINT NOT NULL DEFAULT 0,
    "costoCuotasMinor" BIGINT NOT NULL DEFAULT 0,
    "retencionesMinor" BIGINT NOT NULL DEFAULT 0,
    "netoMinor" BIGINT NOT NULL,
    "devueltoMinor" BIGINT NOT NULL DEFAULT 0,
    "liberaAt" TIMESTAMPTZ(6),
    "liberada" BOOLEAN NOT NULL DEFAULT false,
    "estadoMp" VARCHAR(30) NOT NULL,
    "pagadoAt" TIMESTAMPTZ(6) NOT NULL,
    "proximaConsultaAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "consultadaAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "detalle" VARCHAR(300),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "MercadoPagoLiquidacion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MercadoPagoLiquidacion_organizationId_pagadoAt_idx" ON "MercadoPagoLiquidacion"("organizationId", "pagadoAt");

-- CreateIndex
CREATE INDEX "MercadoPagoLiquidacion_liberada_proximaConsultaAt_idx" ON "MercadoPagoLiquidacion"("liberada", "proximaConsultaAt");

-- CreateIndex
CREATE INDEX "MercadoPagoLiquidacion_saleId_idx" ON "MercadoPagoLiquidacion"("saleId");

-- CreateIndex
CREATE UNIQUE INDEX "MercadoPagoLiquidacion_organizationId_paymentId_key" ON "MercadoPagoLiquidacion"("organizationId", "paymentId");

-- CreateIndex
CREATE UNIQUE INDEX "MercadoPagoLiquidacion_origen_cobroId_key" ON "MercadoPagoLiquidacion"("origen", "cobroId");


ALTER TABLE "MercadoPagoLiquidacion" ADD CONSTRAINT "MercadoPagoLiquidacion_data_check" CHECK (
  "origen" IN ('QR', 'CATALOGO')
  AND "cobradoMinor" >= 0
  AND "pagadoMinor" >= 0
  AND "comisionMinor" >= 0
  AND "costoCuotasMinor" >= 0
  AND "retencionesMinor" >= 0
  AND "devueltoMinor" >= 0
  AND ("cuotas" IS NULL OR "cuotas" BETWEEN 1 AND 72)
);
