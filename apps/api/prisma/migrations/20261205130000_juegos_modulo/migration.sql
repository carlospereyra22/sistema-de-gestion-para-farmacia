-- Juegos como módulo aparte (SISTEMA-133): lo habilita el panel de plataforma,
-- como el catálogo online, la preventa y los puntos. Apagado por defecto.
ALTER TABLE "Organization" ADD COLUMN "juegosEnabled" BOOLEAN NOT NULL DEFAULT false;

-- Las farmacias que ya armaron juegos o su configuración (SISTEMA-132) los
-- siguen teniendo: no se les apaga lo que estaban usando.
UPDATE "Organization" o SET "juegosEnabled" = true
WHERE EXISTS (SELECT 1 FROM "Juego" j WHERE j."organizationId" = o.id)
   OR EXISTS (SELECT 1 FROM "JuegosConfiguracion" c WHERE c."organizationId" = o.id);
