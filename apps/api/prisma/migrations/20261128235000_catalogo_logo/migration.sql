-- Logo propio del catálogo online (SISTEMA-125). Sin fila, se usa el logo de la
-- farmacia (Organization.documentLogo).
CREATE TABLE "CatalogLogo" (
    "organizationId" UUID NOT NULL,
    "content" BYTEA NOT NULL,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "CatalogLogo_pkey" PRIMARY KEY ("organizationId")
);

ALTER TABLE "CatalogLogo" ADD CONSTRAINT "CatalogLogo_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
