-- Productos sin lote ni vencimiento (SISTEMA-183). Los existentes quedan como
-- estaban: se marca a mano, producto por producto.
ALTER TABLE "Product" ADD COLUMN "sinLoteNiVencimiento" BOOLEAN NOT NULL DEFAULT false;

-- Un medicamento siempre lleva lote.
ALTER TABLE "Product" ADD CONSTRAINT "Product_sinLoteNiVencimiento_medication_check"
  CHECK (NOT ("sinLoteNiVencimiento" AND "isMedication"));
