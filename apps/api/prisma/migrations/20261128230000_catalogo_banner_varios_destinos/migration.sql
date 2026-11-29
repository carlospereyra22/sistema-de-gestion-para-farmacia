-- Un banner puede llevar a varias ofertas, productos, laboratorios o categorías
-- (SISTEMA-125). Los banners anteriores conservan su único id en "linkValue".
ALTER TABLE "CatalogBanner" ADD COLUMN "linkValues" UUID[] NOT NULL DEFAULT ARRAY[]::UUID[];

ALTER TABLE "CatalogBanner" ADD CONSTRAINT "CatalogBanner_linkValues_check"
  CHECK (cardinality("linkValues") <= 50);

-- El destino con id puede venir en "linkValue" (banners de antes) o en
-- "linkValues" (uno o varios). Búsqueda y "a ningún lado" no llevan lista.
ALTER TABLE "CatalogBanner" DROP CONSTRAINT "CatalogBanner_link_check";
ALTER TABLE "CatalogBanner" ADD CONSTRAINT "CatalogBanner_link_check" CHECK (
    ("linkType" IS NULL AND "linkValue" IS NULL AND cardinality("linkValues") = 0)
    OR ("linkType" = 'ALL_OFFERS' AND "linkValue" IS NULL AND cardinality("linkValues") = 0)
    OR ("linkType" = 'SEARCH' AND "linkValue" IS NOT NULL AND cardinality("linkValues") = 0)
    OR ("linkType" IN ('OFFER', 'LABORATORY', 'CATEGORY', 'PRODUCT')
        AND ("linkValue" IS NOT NULL OR cardinality("linkValues") > 0))
);
