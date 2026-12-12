-- Diseño propio del catálogo online (SISTEMA-139, "Opciones avanzadas"): la
-- página de inicio armada con secciones, el estilo y el encabezado de cada
-- farmacia, y las imágenes que usa. Aditiva: sin diseño, el catálogo de siempre.

CREATE TABLE "CatalogDesign" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "draft" JSONB NOT NULL,
    "published" JSONB,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "publishedAt" TIMESTAMPTZ(6),
    "previewTokenHash" VARCHAR(64),
    "previewExpiresAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "CatalogDesign_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CatalogDesignImage" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "content" BYTEA NOT NULL,
    "mimeType" VARCHAR(20) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CatalogDesignImage_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CatalogDesign_organizationId_key" ON "CatalogDesign"("organizationId");

CREATE INDEX "CatalogDesignImage_organizationId_createdAt_idx" ON "CatalogDesignImage"("organizationId", "createdAt");

ALTER TABLE "CatalogDesign" ADD CONSTRAINT "CatalogDesign_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CatalogDesignImage" ADD CONSTRAINT "CatalogDesignImage_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Sólo imágenes de verdad (lo revisa también la API).
ALTER TABLE "CatalogDesignImage" ADD CONSTRAINT "CatalogDesignImage_mimeType_check" CHECK ("mimeType" IN ('image/jpeg', 'image/png', 'image/webp'));
