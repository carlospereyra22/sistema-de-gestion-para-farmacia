-- Sección Seguimientos (SISTEMA-163): mensaje propio por seguimiento, avisos
-- enviados (a mano, directos o automáticos por WhatsApp), sugeridos
-- descartados y la configuración de WhatsApp de cada farmacia. Sólo agrega.
ALTER TABLE "CustomerFollowUp"
  ADD COLUMN "message" VARCHAR(500),
  ADD COLUMN "autoNotify" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "CustomerFollowUpNotice" (
  "id" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "followUpId" UUID NOT NULL,
  "customerId" UUID NOT NULL,
  "dueOn" DATE NOT NULL,
  "channel" VARCHAR(12) NOT NULL,
  "status" VARCHAR(12) NOT NULL,
  "phone" VARCHAR(40) NOT NULL,
  "message" VARCHAR(1000) NOT NULL,
  "externalId" VARCHAR(128),
  "error" VARCHAR(300),
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "createdById" UUID,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL,
  "sentAt" TIMESTAMPTZ(6),
  CONSTRAINT "CustomerFollowUpNotice_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CustomerFollowUpNotice_channel_check" CHECK ("channel" IN ('MANUAL', 'DIRECTO', 'AUTOMATICO')),
  CONSTRAINT "CustomerFollowUpNotice_status_check" CHECK ("status" IN ('ENVIANDO', 'ENVIADO', 'FALLIDO', 'INCIERTO')),
  CONSTRAINT "CustomerFollowUpNotice_followUpId_fkey" FOREIGN KEY ("followUpId") REFERENCES "CustomerFollowUp"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "CustomerFollowUpNotice_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT,
  CONSTRAINT "CustomerFollowUpNotice_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT,
  CONSTRAINT "CustomerFollowUpNotice_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT
);
CREATE INDEX "CustomerFollowUpNotice_followUpId_dueOn_idx" ON "CustomerFollowUpNotice"("followUpId", "dueOn");
CREATE INDEX "CustomerFollowUpNotice_organizationId_status_idx" ON "CustomerFollowUpNotice"("organizationId", "status");
-- Un solo aviso automático por seguimiento y fecha: con dos copias del worker,
-- la segunda choca acá y no manda el mensaje dos veces.
CREATE UNIQUE INDEX "CustomerFollowUpNotice_automatico_unico" ON "CustomerFollowUpNotice"("followUpId", "dueOn") WHERE "channel" = 'AUTOMATICO';

CREATE TABLE "CustomerFollowUpDismissal" (
  "id" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "customerId" UUID NOT NULL,
  "productId" UUID NOT NULL,
  "createdById" UUID NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CustomerFollowUpDismissal_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CustomerFollowUpDismissal_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT,
  CONSTRAINT "CustomerFollowUpDismissal_productId_organizationId_fkey" FOREIGN KEY ("productId", "organizationId") REFERENCES "Product"("id", "organizationId") ON DELETE RESTRICT,
  CONSTRAINT "CustomerFollowUpDismissal_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT
);
CREATE UNIQUE INDEX "CustomerFollowUpDismissal_customerId_productId_key" ON "CustomerFollowUpDismissal"("customerId", "productId");
CREATE INDEX "CustomerFollowUpDismissal_organizationId_idx" ON "CustomerFollowUpDismissal"("organizationId");

CREATE TABLE "WhatsappConfig" (
  "organizationId" UUID NOT NULL,
  "defaultMessage" VARCHAR(500) NOT NULL,
  "daysBefore" INTEGER NOT NULL DEFAULT 1,
  "autoEnabled" BOOLEAN NOT NULL DEFAULT false,
  "sendHour" INTEGER NOT NULL DEFAULT 10,
  "phoneNumberId" VARCHAR(40),
  "encryptedToken" TEXT,
  "templateName" VARCHAR(120),
  "templateLanguage" VARCHAR(10) NOT NULL DEFAULT 'es_AR',
  "lastError" VARCHAR(300),
  "lastErrorAt" TIMESTAMPTZ(6),
  "updatedById" UUID NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "WhatsappConfig_pkey" PRIMARY KEY ("organizationId"),
  CONSTRAINT "WhatsappConfig_daysBefore_check" CHECK ("daysBefore" BETWEEN 0 AND 7),
  CONSTRAINT "WhatsappConfig_sendHour_check" CHECK ("sendHour" BETWEEN 7 AND 21),
  -- Prendido sólo con la cuenta completa.
  CONSTRAINT "WhatsappConfig_auto_check" CHECK (
    NOT "autoEnabled" OR ("phoneNumberId" IS NOT NULL AND "encryptedToken" IS NOT NULL AND "templateName" IS NOT NULL)
  ),
  CONSTRAINT "WhatsappConfig_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT,
  CONSTRAINT "WhatsappConfig_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE RESTRICT
);
