-- SISTEMA-207: con qué comprobante arranca cada cobro lo elige cada sucursal, no
-- la empresa entera. Lo que ya estaba elegido pasa a sus sucursales.
ALTER TABLE "Branch" ADD COLUMN "invoiceByDefault" BOOLEAN NOT NULL DEFAULT false;

UPDATE "Branch" AS sucursal
SET "invoiceByDefault" = true
FROM "Organization" AS empresa
WHERE empresa."id" = sucursal."organizationId"
  AND empresa."invoiceByDefault";

-- La columna de la empresa nunca se publicó.
ALTER TABLE "Organization" DROP COLUMN "invoiceByDefault";
