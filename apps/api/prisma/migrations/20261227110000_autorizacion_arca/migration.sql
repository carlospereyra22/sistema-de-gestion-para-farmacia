-- SISTEMA-207: facturar con la autorización que da cada empresa en ARCA.
--
-- La empresa autoriza al proveedor del sistema y deja de necesitar su propio
-- certificado. Todo es nuevo y se agrega: una empresa sin fila en FiscalLink
-- sigue facturando con su certificado, como hasta hoy.

-- Quien firma por las empresas. El CUIT se carga en el panel de plataforma.
CREATE TABLE "FiscalProvider" (
  "id" UUID NOT NULL,
  "environment" VARCHAR(20) NOT NULL,
  "cuit" VARCHAR(11) NOT NULL,
  "legalName" VARCHAR(160) NOT NULL,
  "current" BOOLEAN NOT NULL DEFAULT true,
  "suspendedAt" TIMESTAMPTZ(6),
  "suspendedReason" VARCHAR(300),
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "FiscalProvider_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "FiscalProvider_environment_check" CHECK ("environment" IN ('HOMOLOGATION', 'PRODUCTION')),
  CONSTRAINT "FiscalProvider_cuit_check" CHECK ("cuit" ~ '^[0-9]{11}$')
);
CREATE UNIQUE INDEX "FiscalProvider_environment_cuit_key" ON "FiscalProvider"("environment", "cuit");
-- Uno solo para las altas nuevas.
CREATE UNIQUE INDEX "FiscalProvider_actual_key" ON "FiscalProvider"("environment") WHERE "current";

CREATE TABLE "FiscalProviderCertificate" (
  "id" UUID NOT NULL,
  "providerId" UUID NOT NULL,
  "alias" VARCHAR(60) NOT NULL,
  "status" VARCHAR(20) NOT NULL DEFAULT 'REQUESTED',
  "encryptedPrivateKey" TEXT NOT NULL,
  "csr" TEXT NOT NULL,
  "certificate" TEXT,
  "fingerprint" TEXT,
  "expiresAt" TIMESTAMPTZ(6),
  "activatedAt" TIMESTAMPTZ(6),
  "retiredAt" TIMESTAMPTZ(6),
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "FiscalProviderCertificate_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "FiscalProviderCertificate_status_check"
    CHECK ("status" IN ('REQUESTED', 'READY', 'ACTIVE', 'RETIRED')),
  -- Para usarlo tiene que estar cargado lo que devolvió ARCA.
  CONSTRAINT "FiscalProviderCertificate_cargado_check"
    CHECK ("status" IN ('REQUESTED', 'RETIRED') OR ("certificate" IS NOT NULL AND "expiresAt" IS NOT NULL))
);
CREATE INDEX "FiscalProviderCertificate_providerId_status_idx" ON "FiscalProviderCertificate"("providerId", "status");
-- Uno en uso y otro preparado, para renovarlo sin cortar la facturación.
CREATE UNIQUE INDEX "FiscalProviderCertificate_en_uso_key"
  ON "FiscalProviderCertificate"("providerId") WHERE "status" = 'ACTIVE';
CREATE UNIQUE INDEX "FiscalProviderCertificate_preparado_key"
  ON "FiscalProviderCertificate"("providerId") WHERE "status" IN ('REQUESTED', 'READY');
ALTER TABLE "FiscalProviderCertificate" ADD CONSTRAINT "FiscalProviderCertificate_providerId_fkey"
  FOREIGN KEY ("providerId") REFERENCES "FiscalProvider"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Permisos de acceso de ARCA (duran 12 horas) y el turno para renovarlos. Es
-- una caché compartida por todos los procesos: se puede vaciar.
CREATE TABLE "FiscalAccessTicket" (
  "key" VARCHAR(160) NOT NULL,
  "encryptedTicket" TEXT,
  "issuedAt" TIMESTAMPTZ(6),
  "expiresAt" TIMESTAMPTZ(6),
  "leaseId" UUID,
  "leaseUntil" TIMESTAMPTZ(6),
  "errorCode" VARCHAR(160),
  "errorDetail" VARCHAR(600),
  "retryAt" TIMESTAMPTZ(6),
  "updatedAt" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "FiscalAccessTicket_pkey" PRIMARY KEY ("key"),
  CONSTRAINT "FiscalAccessTicket_completo_check"
    CHECK (("encryptedTicket" IS NULL) = ("expiresAt" IS NULL) AND ("encryptedTicket" IS NULL) = ("issuedAt" IS NULL)),
  CONSTRAINT "FiscalAccessTicket_turno_check" CHECK (("leaseId" IS NULL) = ("leaseUntil" IS NULL))
);
CREATE INDEX "FiscalAccessTicket_updatedAt_idx" ON "FiscalAccessTicket"("updatedAt");

-- Cómo se conecta cada empresa con ARCA. Separa lo que declaró la empresa, lo
-- que aprobó la plataforma y lo que respondió ARCA.
CREATE TABLE "FiscalLink" (
  "id" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "environment" VARCHAR(20) NOT NULL,
  "mode" VARCHAR(20) NOT NULL,
  "providerId" UUID NOT NULL,
  "declaredCuit" VARCHAR(11),
  "declaredAt" TIMESTAMPTZ(6),
  "declaredById" UUID,
  "designationAcceptedAt" TIMESTAMPTZ(6),
  "computerLinkedAt" TIMESTAMPTZ(6),
  "approvedCuit" VARCHAR(11),
  "approvedAt" TIMESTAMPTZ(6),
  "approvedById" UUID,
  "approvalNote" VARCHAR(500),
  "connection" VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  "connectedAt" TIMESTAMPTZ(6),
  "checkedAt" TIMESTAMPTZ(6),
  "checkCode" VARCHAR(40),
  "checkDetail" VARCHAR(600),
  "suspendedAt" TIMESTAMPTZ(6),
  "suspendedById" UUID,
  "suspendedReason" VARCHAR(300),
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "FiscalLink_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "FiscalLink_environment_check" CHECK ("environment" IN ('HOMOLOGATION', 'PRODUCTION')),
  CONSTRAINT "FiscalLink_mode_check" CHECK ("mode" IN ('OWN', 'DELEGATED')),
  CONSTRAINT "FiscalLink_connection_check" CHECK ("connection" IN ('PENDING', 'CONNECTED', 'DENIED')),
  CONSTRAINT "FiscalLink_declarado_check"
    CHECK (("declaredCuit" IS NULL) = ("declaredAt" IS NULL) AND ("declaredCuit" IS NULL OR "declaredCuit" ~ '^[0-9]{11}$')),
  CONSTRAINT "FiscalLink_aprobado_check"
    CHECK (("approvedCuit" IS NULL) = ("approvedAt" IS NULL) AND ("approvedCuit" IS NULL OR "approvedCuit" ~ '^[0-9]{11}$')),
  CONSTRAINT "FiscalLink_conectado_check" CHECK ("connection" <> 'CONNECTED' OR "connectedAt" IS NOT NULL)
);
CREATE UNIQUE INDEX "FiscalLink_organizationId_environment_key" ON "FiscalLink"("organizationId", "environment");
CREATE UNIQUE INDEX "FiscalLink_id_organizationId_key" ON "FiscalLink"("id", "organizationId");
CREATE INDEX "FiscalLink_providerId_idx" ON "FiscalLink"("providerId");
CREATE INDEX "FiscalLink_approvedCuit_idx" ON "FiscalLink"("approvedCuit");
ALTER TABLE "FiscalLink" ADD CONSTRAINT "FiscalLink_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FiscalLink" ADD CONSTRAINT "FiscalLink_providerId_fkey"
  FOREIGN KEY ("providerId") REFERENCES "FiscalProvider"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Constancia de la autorización (formulario F3283/E): foto o PDF.
CREATE TABLE "FiscalLinkReceipt" (
  "id" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "linkId" UUID NOT NULL,
  "cuit" VARCHAR(11) NOT NULL,
  "fileName" VARCHAR(160) NOT NULL,
  "mimeType" VARCHAR(80) NOT NULL,
  "sizeBytes" INTEGER NOT NULL,
  "content" BYTEA NOT NULL,
  "uploadedById" UUID NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FiscalLinkReceipt_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "FiscalLinkReceipt_sizeBytes_check" CHECK ("sizeBytes" BETWEEN 1 AND 10485760),
  CONSTRAINT "FiscalLinkReceipt_mimeType_check"
    CHECK ("mimeType" IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp'))
);
CREATE INDEX "FiscalLinkReceipt_linkId_createdAt_idx" ON "FiscalLinkReceipt"("linkId", "createdAt");
ALTER TABLE "FiscalLinkReceipt" ADD CONSTRAINT "FiscalLinkReceipt_linkId_organizationId_fkey"
  FOREIGN KEY ("linkId", "organizationId") REFERENCES "FiscalLink"("id", "organizationId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

-- Con qué certificado se mandó cada comprobante, para rastrear un incidente.
ALTER TABLE "FiscalAttempt" ADD COLUMN "signer" VARCHAR(160);
