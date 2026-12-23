-- SISTEMA-189: el diseño "Tienda" entre los de partida del catálogo.
ALTER TABLE "CatalogDesign" DROP CONSTRAINT "CatalogDesign_defaultBase_check";
ALTER TABLE "CatalogDesign" ADD CONSTRAINT "CatalogDesign_defaultBase_check"
  CHECK ("defaultBase" IN ('SIEMPRE', 'EJEMPLO', 'BIENESTAR', 'TIENDA'));

-- Lo que deja un cliente en el pie del catálogo: su mail para las novedades o
-- un pedido de arrepentimiento, con su código de trámite.
CREATE TABLE "CatalogContact" (
  "id" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "kind" VARCHAR(20) NOT NULL,
  "code" VARCHAR(12),
  "name" VARCHAR(120),
  "email" VARCHAR(160) NOT NULL,
  "phone" VARCHAR(40),
  "orderReference" VARCHAR(60),
  "detail" VARCHAR(1000),
  "attendedAt" TIMESTAMPTZ(6),
  "attendedById" UUID,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CatalogContact_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CatalogContact_kind_check" CHECK ("kind" IN ('NOVEDADES', 'ARREPENTIMIENTO')),
  -- Un pedido de arrepentimiento siempre tiene su código.
  CONSTRAINT "CatalogContact_code_check" CHECK ("kind" <> 'ARREPENTIMIENTO' OR "code" IS NOT NULL)
);

CREATE UNIQUE INDEX "CatalogContact_organizationId_code_key" ON "CatalogContact"("organizationId", "code");
CREATE INDEX "CatalogContact_organizationId_kind_createdAt_idx" ON "CatalogContact"("organizationId", "kind", "createdAt");
-- El mismo mail se suma una sola vez a las novedades de cada empresa.
CREATE UNIQUE INDEX "CatalogContact_novedades_key" ON "CatalogContact"("organizationId", "email")
  WHERE "kind" = 'NOVEDADES';

ALTER TABLE "CatalogContact" ADD CONSTRAINT "CatalogContact_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
