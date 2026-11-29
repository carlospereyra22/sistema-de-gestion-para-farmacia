-- A qué pedidos aplica el pedido mínimo del catálogo (SISTEMA-125): ALL (todos,
-- como hasta ahora) o DELIVERY (sólo envío a domicilio; el retiro no tiene mínimo).
ALTER TABLE "CatalogSettings" ADD COLUMN "minimumOrderScope" VARCHAR(10) NOT NULL DEFAULT 'ALL';

ALTER TABLE "CatalogSettings" ADD CONSTRAINT "CatalogSettings_minimumOrderScope_check"
  CHECK ("minimumOrderScope" IN ('ALL', 'DELIVERY'));
