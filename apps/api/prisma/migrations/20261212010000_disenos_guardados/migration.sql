-- Diseños guardados del catálogo online (SISTEMA-139, "Mis diseños"): copias
-- con nombre del borrador del diseño propio para volver a usarlas. Hasta 5 por
-- organización (lo controla la API). Aditiva.

CREATE TABLE "CatalogSavedDesign" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "document" JSONB NOT NULL,
    "createdById" UUID,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "CatalogSavedDesign_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CatalogSavedDesign_organizationId_createdAt_idx" ON "CatalogSavedDesign"("organizationId", "createdAt");

ALTER TABLE "CatalogSavedDesign" ADD CONSTRAINT "CatalogSavedDesign_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- El nombre no puede quedar vacío (lo revisa también la API).
ALTER TABLE "CatalogSavedDesign" ADD CONSTRAINT "CatalogSavedDesign_name_check" CHECK (length(btrim("name")) > 0);
