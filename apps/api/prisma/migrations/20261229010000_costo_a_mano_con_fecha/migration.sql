-- Costo editable en Productos (SISTEMA-222): cuándo se escribió el costo a mano.
-- Entre ése y la última compra vale el más nuevo. Los ya cargados quedan sin
-- fecha y siguen como hasta ahora: valen sólo mientras no haya compras.
ALTER TABLE "Product" ADD COLUMN "manualCostAt" TIMESTAMPTZ(6);
