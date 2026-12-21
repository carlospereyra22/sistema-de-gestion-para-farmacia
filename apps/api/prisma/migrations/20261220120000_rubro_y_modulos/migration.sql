-- Empresas de cualquier rubro (SISTEMA-178). Las que ya existen quedan como
-- farmacia y con todos los módulos prendidos: para ellas no cambia nada.
CREATE TYPE "Rubro" AS ENUM ('FARMACIA', 'PANALERA', 'COMERCIO');

ALTER TABLE "Organization"
  ADD COLUMN "rubro" "Rubro" NOT NULL DEFAULT 'FARMACIA',
  ADD COLUMN "modulosApagados" TEXT[] DEFAULT ARRAY[]::TEXT[];
