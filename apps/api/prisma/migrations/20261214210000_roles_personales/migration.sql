-- Permisos ajustados por persona (SISTEMA-152): un cajero puede tener más o
-- menos permisos que los demás cajeros y seguir siendo Cajero. Se guarda como un
-- rol `personal` de esa persona, basado en su rol, con lo que se le suma y lo
-- que se le saca. Si el rol base cambia, el personal se recalcula.
ALTER TABLE "Role"
  ADD COLUMN "personal" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "basadoEnId" UUID,
  ADD COLUMN "agregados" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "quitados" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "Role"
  ADD CONSTRAINT "Role_basadoEnId_fkey" FOREIGN KEY ("basadoEnId") REFERENCES "Role"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Un rol personal siempre sale de otro.
ALTER TABLE "Role"
  ADD CONSTRAINT "Role_personal_check" CHECK (NOT "personal" OR "basadoEnId" IS NOT NULL);
