-- SISTEMA-136: medio de pago Mercado Pago. Va sola y antes que las tablas: PostgreSQL
-- no deja usar un valor nuevo de un enum en la misma transacción que lo agrega.
ALTER TYPE "PaymentMethod" ADD VALUE 'MERCADO_PAGO';
