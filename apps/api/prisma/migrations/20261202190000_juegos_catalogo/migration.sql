-- SISTEMA-132: juegos del catálogo online (ruleta, raspadita, cajas), tickets
-- que el cliente gana comprando y jugadas con premio. Ver docs/JUEGOS.md.
-- Sólo crea tablas nuevas.

-- CreateEnum
CREATE TYPE "JuegoTipo" AS ENUM ('RULETA', 'RASPADITA', 'CAJAS');

-- CreateEnum
CREATE TYPE "JuegoPremioTipo" AS ENUM ('DESCUENTO_PORCENTAJE', 'DESCUENTO_MONTO', 'ENVIO_GRATIS', 'REGALO', 'PUNTOS', 'TICKETS', 'NADA');

-- CreateEnum
CREATE TYPE "JuegoPago" AS ENUM ('TICKETS', 'PUNTOS');

-- CreateEnum
CREATE TYPE "JuegoJugadaEstado" AS ENUM ('SIN_PREMIO', 'ACREDITADO', 'PENDIENTE', 'CANJEADO');

-- CreateEnum
CREATE TYPE "JuegoTicketTipo" AS ENUM ('EARN', 'USE', 'REVERSAL', 'PRIZE', 'ADJUSTMENT');

-- CreateTable
CREATE TABLE "JuegosConfiguracion" (
    "organizationId" UUID NOT NULL,
    "ticketsActivos" BOOLEAN NOT NULL DEFAULT false,
    "ticketCadaMinor" BIGINT,
    "ticketsEnFarmacia" BOOLEAN NOT NULL DEFAULT true,
    "ticketsEnCatalogo" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "JuegosConfiguracion_pkey" PRIMARY KEY ("organizationId")
);

-- CreateTable
CREATE TABLE "Juego" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "tipo" "JuegoTipo" NOT NULL,
    "nombre" VARCHAR(80) NOT NULL,
    "descripcion" VARCHAR(300) NOT NULL DEFAULT '',
    "activo" BOOLEAN NOT NULL DEFAULT false,
    "costoTickets" INTEGER,
    "costoPuntos" INTEGER,
    "limiteDiario" INTEGER,
    "venceDias" INTEGER NOT NULL DEFAULT 30,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "Juego_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JuegoPremio" (
    "id" UUID NOT NULL,
    "juegoId" UUID NOT NULL,
    "nombre" VARCHAR(60) NOT NULL,
    "tipo" "JuegoPremioTipo" NOT NULL,
    "valor" BIGINT,
    "peso" INTEGER NOT NULL,
    "cupo" INTEGER,
    "entregados" INTEGER NOT NULL DEFAULT 0,
    "color" VARCHAR(7),
    "orden" INTEGER NOT NULL DEFAULT 0,
    "activo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "JuegoPremio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JuegoJugada" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "juegoId" UUID NOT NULL,
    "premioId" UUID,
    "customerId" UUID NOT NULL,
    "portalUserId" UUID,
    "requestId" UUID NOT NULL,
    "pago" "JuegoPago" NOT NULL,
    "costo" INTEGER NOT NULL,
    "premioNombre" VARCHAR(60) NOT NULL,
    "premioTipo" "JuegoPremioTipo" NOT NULL,
    "premioValor" BIGINT,
    "estado" "JuegoJugadaEstado" NOT NULL,
    "codigo" VARCHAR(12),
    "venceEn" TIMESTAMPTZ(6),
    "canjeadoEn" TIMESTAMPTZ(6),
    "canjeadoPor" UUID,
    "canjeadoSucursal" UUID,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JuegoJugada_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JuegoTicketMovimiento" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "customerId" UUID NOT NULL,
    "branchId" UUID,
    "tipo" "JuegoTicketTipo" NOT NULL,
    "tickets" INTEGER NOT NULL,
    "saleId" UUID,
    "jugadaId" UUID,
    "nota" VARCHAR(300),
    "actorId" UUID,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JuegoTicketMovimiento_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Juego_organizationId_idx" ON "Juego"("organizationId");

-- CreateIndex
CREATE INDEX "JuegoPremio_juegoId_idx" ON "JuegoPremio"("juegoId");

-- CreateIndex
CREATE UNIQUE INDEX "JuegoJugada_codigo_key" ON "JuegoJugada"("codigo");

-- CreateIndex
CREATE INDEX "JuegoJugada_organizationId_customerId_createdAt_idx" ON "JuegoJugada"("organizationId", "customerId", "createdAt");

-- CreateIndex
CREATE INDEX "JuegoJugada_organizationId_createdAt_idx" ON "JuegoJugada"("organizationId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "JuegoJugada_organizationId_requestId_key" ON "JuegoJugada"("organizationId", "requestId");

-- CreateIndex
CREATE INDEX "JuegoTicketMovimiento_organizationId_customerId_createdAt_idx" ON "JuegoTicketMovimiento"("organizationId", "customerId", "createdAt");

-- CreateIndex
CREATE INDEX "JuegoTicketMovimiento_saleId_idx" ON "JuegoTicketMovimiento"("saleId");

-- AddForeignKey
ALTER TABLE "JuegosConfiguracion" ADD CONSTRAINT "JuegosConfiguracion_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Juego" ADD CONSTRAINT "Juego_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JuegoPremio" ADD CONSTRAINT "JuegoPremio_juegoId_fkey" FOREIGN KEY ("juegoId") REFERENCES "Juego"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JuegoJugada" ADD CONSTRAINT "JuegoJugada_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JuegoJugada" ADD CONSTRAINT "JuegoJugada_juegoId_fkey" FOREIGN KEY ("juegoId") REFERENCES "Juego"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JuegoJugada" ADD CONSTRAINT "JuegoJugada_premioId_fkey" FOREIGN KEY ("premioId") REFERENCES "JuegoPremio"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JuegoJugada" ADD CONSTRAINT "JuegoJugada_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JuegoTicketMovimiento" ADD CONSTRAINT "JuegoTicketMovimiento_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JuegoTicketMovimiento" ADD CONSTRAINT "JuegoTicketMovimiento_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Lo que Prisma no expresa.
ALTER TABLE "JuegosConfiguracion" ADD CONSTRAINT "JuegosConfiguracion_ticket_check"
  CHECK ("ticketCadaMinor" IS NULL OR "ticketCadaMinor" > 0);
ALTER TABLE "JuegosConfiguracion" ADD CONSTRAINT "JuegosConfiguracion_activos_check"
  CHECK (NOT "ticketsActivos" OR "ticketCadaMinor" IS NOT NULL);
ALTER TABLE "Juego" ADD CONSTRAINT "Juego_costos_check"
  CHECK (("costoTickets" IS NULL OR "costoTickets" >= 1)
    AND ("costoPuntos" IS NULL OR "costoPuntos" >= 1)
    AND ("limiteDiario" IS NULL OR "limiteDiario" >= 1)
    AND "venceDias" BETWEEN 1 AND 365);
ALTER TABLE "JuegoPremio" ADD CONSTRAINT "JuegoPremio_valores_check"
  CHECK ("peso" >= 0 AND ("cupo" IS NULL OR "cupo" >= 0) AND "entregados" >= 0
    AND ("valor" IS NULL OR "valor" > 0));
ALTER TABLE "JuegoJugada" ADD CONSTRAINT "JuegoJugada_costo_check" CHECK ("costo" >= 1);

-- Una venta suma tickets una sola vez (reintentos idempotentes).
CREATE UNIQUE INDEX "JuegoTicketMovimiento_earn_sale_key" ON "JuegoTicketMovimiento"("saleId") WHERE "tipo" = 'EARN' AND "saleId" IS NOT NULL;
