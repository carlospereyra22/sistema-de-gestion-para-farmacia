-- SISTEMA-207: una venta con comprobante interno también admite notas de
-- débito, internas como ella. Lo único que sigue prohibido es que una venta se
-- corrija a sí misma.
ALTER TABLE "Sale" DROP CONSTRAINT "Sale_debit_note_check";
ALTER TABLE "Sale" ADD CONSTRAINT "Sale_debit_note_check" CHECK (
  "debitNoteOfId" IS NULL OR "debitNoteOfId" <> "id"
);
