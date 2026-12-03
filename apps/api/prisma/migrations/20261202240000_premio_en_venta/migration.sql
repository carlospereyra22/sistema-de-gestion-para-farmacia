-- Premios de los juegos canjeados en Ventas (SISTEMA-132): la jugada guarda la
-- venta y el descuento que dio. Aditiva.

-- AlterTable
ALTER TABLE "JuegoJugada" ADD COLUMN     "descuentoMinor" BIGINT,
ADD COLUMN     "saleId" UUID;

-- CreateIndex
CREATE UNIQUE INDEX "JuegoJugada_saleId_key" ON "JuegoJugada"("saleId");

-- AddForeignKey
ALTER TABLE "JuegoJugada" ADD CONSTRAINT "JuegoJugada_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- El descuento nunca es negativo y sólo existe junto con la venta.
ALTER TABLE "JuegoJugada" ADD CONSTRAINT "JuegoJugada_descuento_check" CHECK ("descuentoMinor" IS NULL OR "descuentoMinor" >= 0);
ALTER TABLE "JuegoJugada" ADD CONSTRAINT "JuegoJugada_venta_descuento_check" CHECK (("saleId" IS NULL) = ("descuentoMinor" IS NULL));
