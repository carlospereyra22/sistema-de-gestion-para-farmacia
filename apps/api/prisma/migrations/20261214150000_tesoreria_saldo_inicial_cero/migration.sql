-- SISTEMA-151: una cuenta de Tesorería que empezó sin plata. Marca que el
-- saldo inicial ya se revisó y era cero (un movimiento en cero no existe).
ALTER TABLE "CuentaTesoreria" ADD COLUMN "saldoInicialCero" BOOLEAN NOT NULL DEFAULT false;
