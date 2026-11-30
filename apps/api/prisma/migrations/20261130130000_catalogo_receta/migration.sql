-- Medicamentos bajo receta en el catálogo online (SISTEMA-127): la farmacia
-- elige publicarlos y si se pueden enviar o sólo retirar. Apagados, como
-- antes: no se publican.
ALTER TABLE "CatalogSettings" ADD COLUMN "showPrescription" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "CatalogSettings" ADD COLUMN "prescriptionDelivery" BOOLEAN NOT NULL DEFAULT false;
