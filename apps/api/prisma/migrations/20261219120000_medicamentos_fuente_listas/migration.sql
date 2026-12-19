-- Listas completas de precios (SIAFAR, de la Confederación Farmacéutica, FEB e
-- IOMA) como fuente de la base de medicamentos (SISTEMA-166). Sólo amplía los valores admitidos.
ALTER TABLE "MedicineCatalogItem"
  DROP CONSTRAINT "MedicineCatalogItem_priceSource_check",
  ADD CONSTRAINT "MedicineCatalogItem_priceSource_check"
    CHECK ("priceSource" IN ('official', 'preciosderemedios', 'alfabeta', 'listas'));
