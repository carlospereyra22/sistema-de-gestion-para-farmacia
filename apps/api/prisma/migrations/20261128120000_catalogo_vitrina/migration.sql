-- Vitrina del catálogo online (SISTEMA-124): franjas de aviso y banners.

-- Franjas de aviso arriba del catálogo (hasta 5, en cinta corrida) y el
-- espacio entre ellas. Sin avisos, la franja no se muestra.
ALTER TABLE "CatalogSettings" ADD COLUMN     "announcementSpacing" VARCHAR(10) NOT NULL DEFAULT 'NORMAL',
ADD COLUMN     "announcements" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- Banners: imagen JPEG que carga la farmacia. Puede llevar a una oferta, un
-- laboratorio, una categoría, una búsqueda, un producto o al apartado Ofertas.
CREATE TABLE "CatalogBanner" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "content" BYTEA NOT NULL,
    "title" VARCHAR(80) NOT NULL,
    "linkType" VARCHAR(20),
    "linkValue" VARCHAR(80),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "CatalogBanner_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CatalogBanner_organizationId_position_idx" ON "CatalogBanner"("organizationId", "position");

ALTER TABLE "CatalogBanner" ADD CONSTRAINT "CatalogBanner_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Controles que Prisma no expresa.
ALTER TABLE "CatalogSettings" ADD CONSTRAINT "CatalogSettings_announcementSpacing_check"
  CHECK ("announcementSpacing" IN ('COMPACT', 'NORMAL', 'WIDE', 'EXTRA'));

ALTER TABLE "CatalogSettings" ADD CONSTRAINT "CatalogSettings_announcements_check"
  CHECK ("announcements" IS NULL OR cardinality("announcements") <= 5);

ALTER TABLE "CatalogBanner" ADD CONSTRAINT "CatalogBanner_position_check"
  CHECK ("position" >= 0);

-- Destino: sin tipo ni valor; el apartado Ofertas sin valor; o un tipo
-- conocido con su valor.
ALTER TABLE "CatalogBanner" ADD CONSTRAINT "CatalogBanner_link_check" CHECK (
    ("linkType" IS NULL AND "linkValue" IS NULL)
    OR ("linkType" = 'ALL_OFFERS' AND "linkValue" IS NULL)
    OR ("linkType" IN ('OFFER', 'LABORATORY', 'CATEGORY', 'SEARCH', 'PRODUCT') AND "linkValue" IS NOT NULL)
);
