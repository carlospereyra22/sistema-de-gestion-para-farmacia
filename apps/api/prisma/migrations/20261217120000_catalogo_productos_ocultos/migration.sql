-- Productos del catálogo online (SISTEMA-163): la farmacia saca productos
-- sueltos, categorías enteras y laboratorios enteros; y los blísteres de cajas
-- abiertas se ocultan de entrada (también en los catálogos que ya existen).
ALTER TABLE "CatalogSettings"
  ADD COLUMN "hiddenProductIds" UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
  ADD COLUMN "hiddenCategoryIds" UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
  ADD COLUMN "hiddenLaboratoryIds" UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
  ADD COLUMN "hideOpenedBoxUnits" BOOLEAN NOT NULL DEFAULT true;
