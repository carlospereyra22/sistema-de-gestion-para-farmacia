-- Equivalencia del canje (SISTEMA-129): "5 puntos = $1" en lugar de un valor
-- por punto con centavos. Lo guardado hasta ahora queda igual (1 punto).
ALTER TABLE "PointsSettings" ADD COLUMN "pointsPerValue" INTEGER NOT NULL DEFAULT 1;

ALTER TABLE "PointsSettings" ADD CONSTRAINT "PointsSettings_pointsPerValue_check"
  CHECK ("pointsPerValue" BETWEEN 1 AND 1000000);
