-- Planes Farmatec (SISTEMA-152): Gestión, E-commerce e Intelligence.
-- Los importes se cargan desde el panel (Planes): acá quedan en cero.

ALTER TABLE "SubscriptionPlan"
  ADD COLUMN "secondBranchMinor" BIGINT,
  ADD COLUMN "usersPerExtraBranch" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "catalogIncluded" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "iaIncluded" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "offered" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "sortOrder" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "description" TEXT;

ALTER TABLE "SubscriptionPlan"
  ADD CONSTRAINT "SubscriptionPlan_usersPerExtraBranch_check" CHECK ("usersPerExtraBranch" >= 0),
  ADD CONSTRAINT "SubscriptionPlan_secondBranchMinor_check" CHECK ("secondBranchMinor" IS NULL OR "secondBranchMinor" >= 0);

ALTER TABLE "OrganizationSubscription"
  ADD COLUMN "discountPercent" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "discountedCharges" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "OrganizationSubscription"
  ADD CONSTRAINT "OrganizationSubscription_discountPercent_check" CHECK ("discountPercent" BETWEEN 0 AND 100),
  ADD CONSTRAINT "OrganizationSubscription_discountedCharges_check" CHECK ("discountedCharges" >= 0);

-- Estándar sigue igual para quien ya lo tiene (Juncos y producción), pero no se
-- ofrece en las altas nuevas.
UPDATE "SubscriptionPlan" SET "offered" = false, "sortOrder" = 99 WHERE "code" = 'ESTANDAR';

INSERT INTO "SubscriptionPlan" (
  "id", "code", "name", "description", "includedUsers", "includedBranches",
  "secondBranchMinor", "usersPerExtraBranch", "catalogIncluded", "iaIncluded",
  "offered", "sortOrder", "updatedAt"
) VALUES
  (gen_random_uuid(), 'GESTION', 'Gestión', 'Gestión integral de la farmacia', 3, 1, 0, 3, false, false, true, 1, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'ECOMMERCE', 'E-commerce', 'Gestión + tienda online', 3, 1, 0, 3, true, false, true, 2, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'INTELLIGENCE', 'Intelligence', 'Gestión + tienda online + IA', 3, 1, 0, 3, true, true, true, 3, CURRENT_TIMESTAMP)
ON CONFLICT ("code") DO NOTHING;

-- Promoción de alta vigente: cada alta la copia. Se edita desde Planes.
INSERT INTO "PlatformSetting" ("key", "value", "updatedAt")
VALUES ('promocionAlta', '{"trialDays":30,"discountPercent":50,"discountedCharges":1}', CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;
