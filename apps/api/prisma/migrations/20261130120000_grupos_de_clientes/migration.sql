-- Grupos de clientes (SISTEMA-127, de DRO-30 de la droguería): un cliente
-- está en un solo grupo y los banners del catálogo se pueden dirigir a uno o
-- varios grupos (vacío = todos los clientes).
CREATE TABLE "CustomerGroup" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerGroup_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CustomerGroup_organizationId_name_key" ON "CustomerGroup"("organizationId", "name");

ALTER TABLE "Customer" ADD COLUMN "groupId" UUID;

CREATE INDEX "Customer_groupId_idx" ON "Customer"("groupId");

ALTER TABLE "Customer" ADD CONSTRAINT "Customer_groupId_fkey"
  FOREIGN KEY ("groupId") REFERENCES "CustomerGroup"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CatalogBanner" ADD COLUMN "customerGroupIds" UUID[] NOT NULL DEFAULT ARRAY[]::UUID[];

ALTER TABLE "CatalogBanner" ADD CONSTRAINT "CatalogBanner_customerGroupIds_check"
  CHECK (cardinality("customerGroupIds") <= 50);
