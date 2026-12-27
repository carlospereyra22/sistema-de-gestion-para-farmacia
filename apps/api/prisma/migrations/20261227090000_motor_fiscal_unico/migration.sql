-- SISTEMA-207: un solo motor de facturación para los dos ambientes.
--
-- Hasta hoy la factura de prueba de una venta iba en FiscalTrial y la real en
-- FiscalDocument, cada una con su código. Desde ahora todo lo que nace de una
-- venta va en FiscalDocument, con su ambiente. FiscalTrial queda para la prueba
-- suelta de la configuración; sus filas de ventas se copian y quedan de historial.

ALTER TABLE "FiscalDocument"
  ADD COLUMN "contentHash" VARCHAR(64),
  ADD COLUMN "attemptCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "retryCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "nextAttemptAt" TIMESTAMPTZ(6),
  ALTER COLUMN "totalMinor" TYPE BIGINT,
  -- El ambiente se dice siempre: olvidarlo no puede crear una factura real.
  ALTER COLUMN "environment" DROP DEFAULT;

ALTER TABLE "FiscalDocument" ADD CONSTRAINT "FiscalDocument_counts_check"
  CHECK ("attemptCount" >= 0 AND "retryCount" >= 0);

ALTER TABLE "FiscalDocument" DROP CONSTRAINT "FiscalDocument_environment_check";
ALTER TABLE "FiscalDocument" ADD CONSTRAINT "FiscalDocument_environment_check"
  CHECK ("environment" IN ('HOMOLOGATION', 'PRODUCTION'));

-- REVIEW: ARCA tiene ese número con otros datos; lo resuelve una persona.
ALTER TABLE "FiscalDocument" DROP CONSTRAINT "FiscalDocument_status_check";
ALTER TABLE "FiscalDocument" ADD CONSTRAINT "FiscalDocument_status_check"
  CHECK ("status" IN ('HELD', 'QUEUED', 'PENDING', 'UNCERTAIN', 'REVIEW', 'AUTHORIZED', 'REJECTED'));

-- La versión anterior de la API no distingue ambientes y no conoce contentHash.
-- Con estas dos reglas no puede mandar a ARCA real una prueba, ni mientras se
-- publica ni si hay que volver atrás: para enviar tiene que estar la huella, y
-- en la cola nunca está.
ALTER TABLE "FiscalDocument" ADD CONSTRAINT "FiscalDocument_prueba_enviada_check"
  CHECK ("environment" = 'PRODUCTION' OR "status" <> 'PENDING' OR "contentHash" IS NOT NULL);
ALTER TABLE "FiscalDocument" ADD CONSTRAINT "FiscalDocument_prueba_en_cola_check"
  CHECK ("environment" = 'PRODUCTION' OR "status" NOT IN ('HELD', 'QUEUED') OR "contentHash" IS NULL);

-- Un número real no se repite. En homologación ARCA puede reiniciar la cuenta.
DROP INDEX "FiscalDocument_reserved_number";
CREATE UNIQUE INDEX "FiscalDocument_reserved_number"
  ON "FiscalDocument"("issuerCuit", "point", "voucherType", "number")
  WHERE "environment" = 'PRODUCTION' AND "status" IN ('PENDING', 'UNCERTAIN', 'REVIEW', 'AUTHORIZED');

-- Lo que falta resolver, por empresa (la cola) y por serie (antes de numerar).
-- Parciales: siguen siendo chicos aunque haya millones de facturas.
CREATE INDEX "FiscalDocument_por_enviar_idx"
  ON "FiscalDocument"("organizationId", "createdAt")
  WHERE "status" IN ('QUEUED', 'PENDING', 'UNCERTAIN', 'REVIEW');
CREATE INDEX "FiscalDocument_sin_confirmar_idx"
  ON "FiscalDocument"("issuerCuit", "point", "voucherType")
  WHERE "status" IN ('PENDING', 'UNCERTAIN', 'REVIEW');

-- Cada envío a ARCA: qué se mandó, con qué número y qué contestó.
CREATE TABLE "FiscalAttempt" (
  "id" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "documentId" UUID NOT NULL,
  "sequence" INTEGER NOT NULL,
  "number" INTEGER NOT NULL,
  "content" JSONB NOT NULL,
  "contentHash" VARCHAR(64) NOT NULL,
  "result" VARCHAR(20) NOT NULL DEFAULT 'SENDING',
  "codes" VARCHAR(200),
  "detail" TEXT,
  "actorId" UUID,
  "sentAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "finishedAt" TIMESTAMPTZ(6),
  "checks" INTEGER NOT NULL DEFAULT 0,
  "lastCheckAt" TIMESTAMPTZ(6),
  CONSTRAINT "FiscalAttempt_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "FiscalAttempt_sequence_check" CHECK ("sequence" >= 1 AND "checks" >= 0),
  CONSTRAINT "FiscalAttempt_number_check" CHECK ("number" BETWEEN 1 AND 99999999),
  CONSTRAINT "FiscalAttempt_result_check"
    CHECK ("result" IN ('SENDING', 'AUTHORIZED', 'REJECTED', 'UNCERTAIN', 'REVIEW', 'NOT_ISSUED'))
);
CREATE UNIQUE INDEX "FiscalAttempt_documentId_sequence_key" ON "FiscalAttempt"("documentId", "sequence");
CREATE INDEX "FiscalAttempt_organizationId_sentAt_idx" ON "FiscalAttempt"("organizationId", "sentAt");
ALTER TABLE "FiscalAttempt" ADD CONSTRAINT "FiscalAttempt_documentId_organizationId_fkey"
  FOREIGN KEY ("documentId", "organizationId") REFERENCES "FiscalDocument"("id", "organizationId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

-- Huella de la venta pedida: la misma clave con otro contenido da conflicto.
ALTER TABLE "Sale" ADD COLUMN "requestHash" VARCHAR(64);

-- Facturas de prueba hechas desde una venta. Conservan su id. Una que había
-- quedado a medio enviar pasa a «sin confirmar»: se consulta, no se reenvía.
INSERT INTO "FiscalDocument" (
  "id", "organizationId", "branchId", "sourceSaleId", "requestId", "environment",
  "kind", "status", "issuerCuit", "point", "voucherType", "number", "date",
  "totalMinor", "docType", "docNumber", "recipientVatId", "issuer", "saleSnapshot",
  "cae", "caeExpires", "detail", "deferredReason", "releasedAt", "createdAt", "updatedAt"
)
SELECT
  t."id", t."organizationId", s."branchId", t."sourceSaleId", t."requestId", 'HOMOLOGATION',
  'INVOICE', CASE t."status" WHEN 'PENDING' THEN 'UNCERTAIN' ELSE t."status" END,
  t."issuer" ->> 'cuit', t."point", t."voucherType", t."number", t."date",
  t."totalMinor", t."docType", t."docNumber",
  CASE t."saleSnapshot" -> 'recipient' ->> 'vatId' WHEN '1' THEN 1 WHEN '4' THEN 4 WHEN '6' THEN 6 ELSE 5 END,
  t."issuer", COALESCE(t."saleSnapshot", '{}'::jsonb),
  t."cae", t."caeExpires", t."detail", t."deferredReason", t."releasedAt", t."createdAt", t."updatedAt"
FROM "FiscalTrial" t
JOIN "Sale" s ON s."id" = t."sourceSaleId" AND s."organizationId" = t."organizationId"
WHERE t."kind" = 'INVOICE'
  AND t."voucherType" = 11
  AND t."issuer" ->> 'cuit' ~ '^[0-9]{11}$'
  AND (t."number" IS NULL OR t."number" BETWEEN 1 AND 99999999)
  AND (t."status" <> 'AUTHORIZED'
    OR (t."number" IS NOT NULL AND t."cae" ~ '^[0-9]{14}$' AND t."caeExpires" ~ '^[0-9]{8}$'))
  AND NOT EXISTS (
    SELECT 1 FROM "FiscalDocument" d
    WHERE d."sourceSaleId" = t."sourceSaleId" AND d."kind" = 'INVOICE'
  )
ON CONFLICT DO NOTHING;

-- Sus notas de crédito. Nacen liquidadas: la devolución ya movió plata y stock.
INSERT INTO "FiscalDocument" (
  "id", "organizationId", "branchId", "sourceSaleId", "requestId", "environment",
  "kind", "originalId", "customerReturnId", "reason", "settledAt", "status",
  "issuerCuit", "point", "voucherType", "number", "date",
  "totalMinor", "docType", "docNumber", "recipientVatId", "issuer", "saleSnapshot",
  "cae", "caeExpires", "detail", "createdAt", "updatedAt"
)
SELECT
  t."id", t."organizationId", o."branchId", t."creditSaleId", t."requestId", 'HOMOLOGATION',
  'CREDIT_NOTE', t."originalId", t."customerReturnId", t."reason", t."createdAt",
  CASE t."status" WHEN 'PENDING' THEN 'UNCERTAIN' ELSE t."status" END,
  o."issuerCuit", t."point", t."voucherType", t."number", t."date",
  t."totalMinor", t."docType", t."docNumber", o."recipientVatId",
  t."issuer", COALESCE(t."saleSnapshot", '{}'::jsonb),
  t."cae", t."caeExpires", t."detail", t."createdAt", t."updatedAt"
FROM "FiscalTrial" t
JOIN "FiscalDocument" o
  ON o."id" = t."originalId" AND o."organizationId" = t."organizationId"
  AND o."environment" = 'HOMOLOGATION' AND o."sourceSaleId" = t."creditSaleId"
WHERE t."kind" = 'CREDIT_NOTE'
  AND t."voucherType" = 13
  AND (t."number" IS NULL OR t."number" BETWEEN 1 AND 99999999)
  AND (t."status" <> 'AUTHORIZED'
    OR (t."number" IS NOT NULL AND t."cae" ~ '^[0-9]{14}$' AND t."caeExpires" ~ '^[0-9]{8}$'))
ON CONFLICT DO NOTHING;
