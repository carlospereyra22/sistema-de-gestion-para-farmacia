-- Sin imagen para celular, qué parte de la apaisada se ve en el teléfono (SISTEMA-140).
ALTER TABLE "CatalogBanner" ADD COLUMN "mobileFit" VARCHAR(10) NOT NULL DEFAULT 'IZQUIERDA';
ALTER TABLE "CatalogBanner" ADD CONSTRAINT "CatalogBanner_mobileFit_check" CHECK ("mobileFit" IN ('IZQUIERDA', 'CENTRO', 'DERECHA', 'ENTERA'));
