-- El redondeo se aplica sólo al vender y ya no cambia el precio guardado
-- (SISTEMA-184): no hace falta distinguir los precios escritos a mano.
ALTER TABLE "ReglaRedondeo" DROP COLUMN "preciosEscritos";
