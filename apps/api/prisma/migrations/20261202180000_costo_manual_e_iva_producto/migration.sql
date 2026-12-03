-- SISTEMA-132 (de DRO-17 y DRO-31 de la droguería): costo a mano e IVA de cada
-- producto. Sólo agrega columnas.

-- Costo cargado a mano para un producto que todavía no tiene compras. En cuanto
-- entra una compra manda el costo de la última compra.
ALTER TABLE "Product" ADD COLUMN "manualCostMinor" BIGINT;

ALTER TABLE "Product" ADD CONSTRAINT "Product_manualCostMinor_check"
  CHECK ("manualCostMinor" IS NULL OR "manualCostMinor" >= 0);

-- IVA del producto: Con IVA (21 % o 10,5 %) o Sin IVA (exento). Farmacia emite
-- Factura C, que no lo discrimina: no cambia la facturación.
CREATE TYPE "AlicuotaIva" AS ENUM ('IVA_21', 'IVA_10_5', 'EXENTO');

ALTER TABLE "Product" ADD COLUMN "vatRate" "AlicuotaIva";

-- Valor de arranque de los productos ya cargados, como en la droguería:
-- medicamentos sin IVA (exentos), el resto 21 %. Se cambia en la ficha.
UPDATE "Product" SET "vatRate" = CASE WHEN "isMedication" THEN 'EXENTO'::"AlicuotaIva" ELSE 'IVA_21'::"AlicuotaIva" END;
