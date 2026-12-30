-- Payway y MODO en la tienda online (SISTEMA-225): cada empresa conecta su
-- propia cuenta. Todo aditivo y apagado: nadie lo ve hasta que el panel de
-- plataforma lo habilite.

-- AlterTable
ALTER TABLE "Organization" ADD COLUMN     "modoEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "paywayEnabled" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "CatalogSettings" ADD COLUMN     "modoEnabled" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "CobroConexion" (
    "organizationId" UUID NOT NULL,
    "provider" VARCHAR(20) NOT NULL,
    "entorno" VARCHAR(20) NOT NULL,
    "cuenta" VARCHAR(60) NOT NULL,
    "procesador" VARCHAR(40),
    "publicKey" VARCHAR(120),
    "encryptedCredentials" TEXT,
    "encryptedToken" TEXT,
    "tokenExpiresAt" TIMESTAMPTZ(6),
    "renovandoHasta" TIMESTAMPTZ(6),
    "estado" VARCHAR(20) NOT NULL DEFAULT 'ACTIVA',
    "verificadaAt" TIMESTAMPTZ(6),
    "catalogEnabled" BOOLEAN NOT NULL DEFAULT false,
    "conectadaPorId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "CobroConexion_pkey" PRIMARY KEY ("organizationId","provider")
);

-- AddForeignKey
ALTER TABLE "CobroConexion" ADD CONSTRAINT "CobroConexion_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Una cuenta activa siempre tiene sus claves; una desconectada, nunca. MODO
-- necesita además su código de procesador y Payway su clave pública.
ALTER TABLE "CobroConexion" ADD CONSTRAINT "CobroConexion_data_check" CHECK (
  "provider" IN ('PAYWAY', 'MODO')
  AND "entorno" IN ('PRUEBA', 'PRODUCCION')
  AND "estado" IN ('ACTIVA', 'REVINCULAR', 'DESCONECTADA')
  AND length(btrim("cuenta")) > 0
  AND ("estado" = 'DESCONECTADA') = ("encryptedCredentials" IS NULL)
  AND ("estado" <> 'DESCONECTADA' OR ("encryptedToken" IS NULL AND NOT "catalogEnabled"))
  AND ("provider" <> 'MODO' OR "procesador" IS NOT NULL)
  AND ("provider" <> 'PAYWAY' OR "publicKey" IS NOT NULL)
);

-- Los pedidos de la tienda ahora aceptan MODO.
ALTER TABLE "CatalogOrder" DROP CONSTRAINT "CatalogOrder_paymentMethod_check";
ALTER TABLE "CatalogOrder" ADD CONSTRAINT "CatalogOrder_paymentMethod_check"
  CHECK ("paymentMethod" IS NULL OR "paymentMethod" IN ('CASH', 'TRANSFER', 'ACCOUNT', 'CARD', 'MERCADO_PAGO', 'MODO'));

ALTER TABLE "CatalogOrder" DROP CONSTRAINT "CatalogOrder_paymentStatus_check";
ALTER TABLE "CatalogOrder" ADD CONSTRAINT "CatalogOrder_paymentStatus_check"
  CHECK (
    ("paymentStatus" IS NULL AND ("paymentMethod" IS NULL OR "paymentMethod" NOT IN ('CARD', 'MERCADO_PAGO', 'MODO')))
    OR ("paymentStatus" IN ('ESPERANDO_CONFIRMACION', 'ESPERANDO_PAGO', 'PAGADO', 'REVISAR', 'DEVUELTO', 'VENCIDO')
        AND "paymentMethod" IN ('CARD', 'MERCADO_PAGO', 'MODO'))
  );

-- Quién puede cobrar un pedido: se suma MODO.
ALTER TABLE "CatalogPayment" DROP CONSTRAINT "CatalogPayment_data_check";
ALTER TABLE "CatalogPayment" ADD CONSTRAINT "CatalogPayment_data_check" CHECK (
  "provider" IN ('MERCADO_PAGO', 'PAYWAY', 'MODO')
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
