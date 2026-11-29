-- Paleta de 10 colores de cada farmacia (SISTEMA-124, viene de DRO-23 de la
-- droguería). Null = los colores de siempre.
ALTER TABLE "Organization" ADD COLUMN "paleta" JSONB;
