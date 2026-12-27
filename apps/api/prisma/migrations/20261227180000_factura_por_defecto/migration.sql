-- SISTEMA-207: con qué comprobante arranca cada cobro. Falso = comprobante
-- interno, como hasta ahora.
ALTER TABLE "Organization" ADD COLUMN "invoiceByDefault" BOOLEAN NOT NULL DEFAULT false;
