-- Cobros online del catálogo (SISTEMA-179, etapa 2): tarjeta y billetera de
-- Mercado Pago (después Payway y MODO), cuotas y convenios de pago. Todo
-- aditivo: con los medios nuevos apagados el catálogo sigue como antes.

-- AlterTable
ALTER TABLE "MercadoPagoConexion" ADD COLUMN     "catalogEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "publicKey" VARCHAR(120);

-- AlterTable
ALTER TABLE "CatalogSettings" ADD COLUMN     "cardCreditEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "cardDebitEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "cardMaxInstallments" INTEGER,
ADD COLUMN     "installmentsCheck" JSONB;

-- AlterTable
ALTER TABLE "CatalogOrder" ADD COLUMN     "paymentBenefit" JSONB,
ADD COLUMN     "paymentStatus" VARCHAR(30);

-- CreateTable
CREATE TABLE "CatalogPayment" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "branchId" UUID NOT NULL,
    "orderId" UUID NOT NULL,
    "provider" VARCHAR(20) NOT NULL,
    "providerAccount" VARCHAR(60) NOT NULL,
    "kind" VARCHAR(20) NOT NULL,
    "amountMinor" BIGINT NOT NULL,
    "pointsDiscountMinor" BIGINT NOT NULL DEFAULT 0,
    "benefitDiscountMinor" BIGINT NOT NULL DEFAULT 0,
    "benefit" JSONB,
    "paidTotalMinor" BIGINT,
    "installments" INTEGER,
    "interestFree" BOOLEAN,
    "cardBrand" VARCHAR(40),
    "cardType" VARCHAR(30),
    "issuerName" VARCHAR(80),
    "status" VARCHAR(20) NOT NULL DEFAULT 'CREANDO',
    "externalOrderId" VARCHAR(64),
    "externalPaymentId" VARCHAR(64),
    "challengeUrl" VARCHAR(1000),
    "checkoutUrl" VARCHAR(1000),
    "detail" VARCHAR(300),
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "paidAt" TIMESTAMPTZ(6),
    "saleId" UUID,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "CatalogPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CatalogPaymentRefund" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "paymentId" UUID NOT NULL,
    "saleId" UUID,
    "customerReturnId" UUID,
    "actorId" UUID,
    "amountMinor" BIGINT NOT NULL,
    "motivo" VARCHAR(300) NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'PENDIENTE',
    "refundId" VARCHAR(64),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "detail" VARCHAR(300),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "CatalogPaymentRefund_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentBenefit" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "entity" VARCHAR(80) NOT NULL,
    "type" VARCHAR(30) NOT NULL,
    "channel" VARCHAR(20) NOT NULL DEFAULT 'TARJETA',
    "provider" VARCHAR(20),
    "cardBrand" VARCHAR(40),
    "issuerName" VARCHAR(80),
    "cardType" VARCHAR(30),
    "campaignId" VARCHAR(80),
    "percentBps" INTEGER,
    "capMinor" BIGINT,
    "minPurchaseMinor" BIGINT,
    "installments" INTEGER,
    "weekdays" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "validFrom" DATE NOT NULL,
    "validTo" DATE,
    "branchIds" UUID[] DEFAULT ARRAY[]::UUID[],
    "excludedCategoryIds" UUID[] DEFAULT ARRAY[]::UUID[],
    "excludedProductIds" UUID[] DEFAULT ARRAY[]::UUID[],
    "activation" VARCHAR(200),
    "stackable" BOOLEAN NOT NULL DEFAULT false,
    "priority" INTEGER NOT NULL DEFAULT 0,
    "terms" VARCHAR(1000),
    "reference" VARCHAR(200),
    "source" VARCHAR(30) NOT NULL DEFAULT 'DECLARADO_COMERCIO',
    "status" VARCHAR(20) NOT NULL DEFAULT 'BORRADOR',
    "confirmedById" UUID,
    "confirmedAt" TIMESTAMPTZ(6),
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "PaymentBenefit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CatalogPayment_externalOrderId_key" ON "CatalogPayment"("externalOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "CatalogPayment_saleId_key" ON "CatalogPayment"("saleId");

-- CreateIndex
CREATE INDEX "CatalogPayment_orderId_idx" ON "CatalogPayment"("orderId");

-- CreateIndex
CREATE INDEX "CatalogPayment_status_updatedAt_idx" ON "CatalogPayment"("status", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "CatalogPayment_id_organizationId_key" ON "CatalogPayment"("id", "organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "CatalogPaymentRefund_customerReturnId_key" ON "CatalogPaymentRefund"("customerReturnId");

-- CreateIndex
CREATE INDEX "CatalogPaymentRefund_paymentId_idx" ON "CatalogPaymentRefund"("paymentId");

-- CreateIndex
CREATE INDEX "CatalogPaymentRefund_status_nextAttemptAt_idx" ON "CatalogPaymentRefund"("status", "nextAttemptAt");

-- CreateIndex
CREATE INDEX "PaymentBenefit_organizationId_status_idx" ON "PaymentBenefit"("organizationId", "status");

-- AddForeignKey
ALTER TABLE "CatalogPayment" ADD CONSTRAINT "CatalogPayment_orderId_organizationId_fkey" FOREIGN KEY ("orderId", "organizationId") REFERENCES "CatalogOrder"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CatalogPaymentRefund" ADD CONSTRAINT "CatalogPaymentRefund_paymentId_organizationId_fkey" FOREIGN KEY ("paymentId", "organizationId") REFERENCES "CatalogPayment"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentBenefit" ADD CONSTRAINT "PaymentBenefit_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Los pedidos del catálogo ahora aceptan tarjeta y Mercado Pago.
ALTER TABLE "CatalogOrder" DROP CONSTRAINT "CatalogOrder_paymentMethod_check";
ALTER TABLE "CatalogOrder" ADD CONSTRAINT "CatalogOrder_paymentMethod_check"
  CHECK ("paymentMethod" IS NULL OR "paymentMethod" IN ('CASH', 'TRANSFER', 'ACCOUNT', 'CARD', 'MERCADO_PAGO'));

-- El estado del cobro online sólo existe en los pedidos con tarjeta o Mercado Pago.
ALTER TABLE "CatalogOrder" ADD CONSTRAINT "CatalogOrder_paymentStatus_check"
  CHECK (
    ("paymentStatus" IS NULL AND ("paymentMethod" IS NULL OR "paymentMethod" NOT IN ('CARD', 'MERCADO_PAGO')))
    OR ("paymentStatus" IN ('ESPERANDO_CONFIRMACION', 'ESPERANDO_PAGO', 'PAGADO', 'REVISAR', 'DEVUELTO', 'VENCIDO')
        AND "paymentMethod" IN ('CARD', 'MERCADO_PAGO'))
  );

ALTER TABLE "CatalogSettings" ADD CONSTRAINT "CatalogSettings_cardMaxInstallments_check"
  CHECK ("cardMaxInstallments" IS NULL OR "cardMaxInstallments" BETWEEN 1 AND 36);
ALTER TABLE "CatalogSettings" ADD CONSTRAINT "CatalogSettings_cardTypes_check"
  CHECK ("cardCreditEnabled" OR "cardDebitEnabled");

ALTER TABLE "CatalogPayment" ADD CONSTRAINT "CatalogPayment_data_check" CHECK (
  "provider" IN ('MERCADO_PAGO', 'PAYWAY')
  AND "kind" IN ('TARJETA', 'BILLETERA', 'MODO')
  AND "status" IN ('CREANDO', 'PENDIENTE', 'VALIDANDO', 'PAGADO', 'RECHAZADO', 'CANCELADO', 'VENCIDO', 'DEVUELTO', 'REVISAR')
  AND "amountMinor" > 0
  AND "pointsDiscountMinor" >= 0
  AND "benefitDiscountMinor" >= 0
  AND ("paidTotalMinor" IS NULL OR "paidTotalMinor" >= "amountMinor")
  AND ("installments" IS NULL OR "installments" BETWEEN 1 AND 36)
  AND ("status" <> 'PAGADO' OR "paidAt" IS NOT NULL)
  AND ("saleId" IS NULL OR "status" IN ('PAGADO', 'DEVUELTO'))
);

-- Un solo intento vivo por pedido: nunca se abre otro cobro con uno pendiente,
-- incierto o pagado.
CREATE UNIQUE INDEX "CatalogPayment_one_live_per_order" ON "CatalogPayment"("orderId")
  WHERE "status" IN ('CREANDO', 'PENDIENTE', 'VALIDANDO', 'PAGADO', 'REVISAR');

ALTER TABLE "CatalogPaymentRefund" ADD CONSTRAINT "CatalogPaymentRefund_data_check" CHECK (
  "amountMinor" > 0
  AND "status" IN ('PENDIENTE', 'HECHA', 'RECHAZADA')
  AND "attempts" >= 0
);

ALTER TABLE "PaymentBenefit" ADD CONSTRAINT "PaymentBenefit_data_check" CHECK (
  "type" IN ('DESCUENTO_INMEDIATO', 'REINTEGRO', 'CUOTAS_SIN_INTERES')
  AND "channel" IN ('TARJETA', 'MODO', 'BILLETERA_MP')
  AND "source" IN ('DECLARADO_COMERCIO', 'VERIFICADO_PROVEEDOR')
  AND "status" IN ('BORRADOR', 'ACTIVO', 'PAUSADO')
  AND ("cardType" IS NULL OR "cardType" IN ('credit_card', 'debit_card', 'prepaid_card'))
  AND ("percentBps" IS NULL OR "percentBps" BETWEEN 1 AND 10000)
  AND ("capMinor" IS NULL OR "capMinor" > 0)
  AND ("minPurchaseMinor" IS NULL OR "minPurchaseMinor" > 0)
  AND ("installments" IS NULL OR "installments" BETWEEN 2 AND 36)
  AND ("validTo" IS NULL OR "validTo" >= "validFrom")
  AND ("type" = 'CUOTAS_SIN_INTERES' OR "percentBps" IS NOT NULL)
  AND ("type" <> 'CUOTAS_SIN_INTERES' OR "installments" IS NOT NULL)
  AND ("status" <> 'ACTIVO' OR "confirmedAt" IS NOT NULL)
  AND weekdays <@ ARRAY[0,1,2,3,4,5,6]
);
