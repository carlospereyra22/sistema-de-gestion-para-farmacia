-- Imagen para celular de los banners del catálogo online (SISTEMA-140): opcional.
ALTER TABLE "CatalogBanner" ADD COLUMN "mobileContent" BYTEA;
ALTER TABLE "CatalogBanner" ADD COLUMN "hasMobileImage" BOOLEAN NOT NULL DEFAULT false;
