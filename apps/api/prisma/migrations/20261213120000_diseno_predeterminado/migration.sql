-- SISTEMA-140: diseño predeterminado del catálogo, al que lleva "Volver al de siempre".
ALTER TABLE "CatalogDesign" ADD COLUMN "defaultBase" VARCHAR(20) NOT NULL DEFAULT 'SIEMPRE';

ALTER TABLE "CatalogDesign" ADD CONSTRAINT "CatalogDesign_defaultBase_check"
  CHECK ("defaultBase" IN ('SIEMPRE', 'EJEMPLO', 'BIENESTAR'));
