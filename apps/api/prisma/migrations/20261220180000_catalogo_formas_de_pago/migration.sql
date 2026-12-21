-- Formas de pago del catálogo online (SISTEMA-179). Cada farmacia elige qué
-- acepta: efectivo, transferencia (a una o varias cuentas), tarjeta y Mercado
-- Pago. Todas arrancan apagadas, también en los catálogos que ya existían
-- (decisión del usuario): hasta ahora efectivo y transferencia se ofrecían siempre.
ALTER TABLE "CatalogSettings" ADD COLUMN     "cardEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "cardProvider" VARCHAR(20) NOT NULL DEFAULT 'MERCADO_PAGO',
ADD COLUMN     "cashEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "mercadoPagoEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "transferEnabled" BOOLEAN NOT NULL DEFAULT false;

-- Hoy sólo Mercado Pago cobra con tarjeta.
ALTER TABLE "CatalogSettings" ADD CONSTRAINT "CatalogSettings_cardProvider_check"
  CHECK ("cardProvider" IN ('MERCADO_PAGO'));

-- Cuentas para transferir: una o varias por farmacia (su banco, su billetera),
-- hasta 5, en orden. CBU o CVU de 22 números o alias de 6 a 20 letras, números,
-- puntos o guiones; CUIT de 11 números (los dígitos verificadores los revisa la API).
CREATE TABLE "CatalogTransferAccount" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "cbu" VARCHAR(22),
    "alias" VARCHAR(20),
    "holder" VARCHAR(120) NOT NULL,
    "cuit" VARCHAR(11) NOT NULL,
    "bank" VARCHAR(80),
    "note" VARCHAR(200),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CatalogTransferAccount_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "CatalogTransferAccount_data_check" CHECK (
      ("cbu" IS NOT NULL OR "alias" IS NOT NULL)
      AND ("cbu" IS NULL OR "cbu" ~ '^[0-9]{22}$')
      AND ("alias" IS NULL OR "alias" ~ '^[A-Za-z0-9.-]{6,20}$')
      AND "cuit" ~ '^[0-9]{11}$'
      AND length(btrim("holder")) > 0
      AND "position" BETWEEN 0 AND 4
    )
);

CREATE UNIQUE INDEX "CatalogTransferAccount_organizationId_position_key" ON "CatalogTransferAccount"("organizationId", "position");

ALTER TABLE "CatalogTransferAccount" ADD CONSTRAINT "CatalogTransferAccount_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "CatalogSettings"("organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- «Pago recibido» de una transferencia: quién lo marcó y cuándo. Y a qué cuenta
-- transfirió el cliente: una foto de la cuenta del momento (no cambia si la
-- farmacia después edita sus cuentas).
ALTER TABLE "CatalogOrder" ADD COLUMN     "paymentConfirmedAt" TIMESTAMPTZ(6),
ADD COLUMN     "paymentConfirmedById" UUID,
ADD COLUMN     "transferAccount" JSONB;

ALTER TABLE "CatalogOrder" ADD CONSTRAINT "CatalogOrder_paymentConfirmed_check"
  CHECK (("paymentConfirmedAt" IS NULL) = ("paymentConfirmedById" IS NULL));

ALTER TABLE "CatalogOrder" ADD CONSTRAINT "CatalogOrder_transferAccount_check"
  CHECK ("transferAccount" IS NULL OR jsonb_typeof("transferAccount") = 'object');

-- Comprobantes de transferencia que adjunta el cliente: foto o PDF, hasta 10 MB.
CREATE TABLE "CatalogOrderReceipt" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "orderId" UUID NOT NULL,
    "portalUserId" UUID NOT NULL,
    "fileName" VARCHAR(160) NOT NULL,
    "mimeType" VARCHAR(80) NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "content" BYTEA NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CatalogOrderReceipt_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "CatalogOrderReceipt_file_check" CHECK (
      "sizeBytes" > 0
      AND "sizeBytes" <= 10485760
      AND octet_length("content") = "sizeBytes"
      AND "mimeType" IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')
    )
);

CREATE INDEX "CatalogOrderReceipt_orderId_idx" ON "CatalogOrderReceipt"("orderId");

CREATE INDEX "CatalogOrderReceipt_organizationId_idx" ON "CatalogOrderReceipt"("organizationId");

ALTER TABLE "CatalogOrderReceipt" ADD CONSTRAINT "CatalogOrderReceipt_orderId_organizationId_fkey" FOREIGN KEY ("orderId", "organizationId") REFERENCES "CatalogOrder"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;
