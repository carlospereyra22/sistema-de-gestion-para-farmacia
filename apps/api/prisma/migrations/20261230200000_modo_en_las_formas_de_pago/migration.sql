-- MODO como forma de pago de un pedido de la tienda online (SISTEMA-225).
-- Va sola: Postgres no deja usar un valor recién agregado en la misma migración.
ALTER TYPE "PaymentMethod" ADD VALUE 'MODO';
