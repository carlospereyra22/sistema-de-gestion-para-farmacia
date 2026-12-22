-- Sin lote y sin vencimiento por separado (SISTEMA-183, pedido del usuario):
-- la opción única pasa a ser dos. Lo ya marcado queda con las dos.
ALTER TABLE "Product" RENAME COLUMN "sinLoteNiVencimiento" TO "sinLote";
ALTER TABLE "Product" RENAME CONSTRAINT "Product_sinLoteNiVencimiento_medication_check"
  TO "Product_sinLote_medication_check";

ALTER TABLE "Product" ADD COLUMN "sinVencimiento" BOOLEAN NOT NULL DEFAULT false;
UPDATE "Product" SET "sinVencimiento" = true WHERE "sinLote";
ALTER TABLE "Product" ADD CONSTRAINT "Product_sinVencimiento_medication_check"
  CHECK (NOT ("sinVencimiento" AND "isMedication"));
