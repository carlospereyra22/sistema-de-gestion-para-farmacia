-- Medicamento genérico (SISTEMA-127). Los productos existentes quedan como no
-- genéricos; la farmacia los marca a mano.
ALTER TABLE "Product" ADD COLUMN "isGeneric" BOOLEAN NOT NULL DEFAULT false;

-- Sólo un medicamento puede ser genérico.
ALTER TABLE "Product" ADD CONSTRAINT "Product_isGeneric_medication_check"
  CHECK (NOT "isGeneric" OR "isMedication");
