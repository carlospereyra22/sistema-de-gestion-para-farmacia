-- Forma de pago del pedido del catálogo (SISTEMA-129): el cliente elige
-- efectivo, transferencia o cuenta corriente y, al entregarlo, se registra la
-- venta. Los pedidos anteriores quedan sin forma de pago (se vendían a mano).
ALTER TABLE "CatalogOrder" ADD COLUMN "paymentMethod" "PaymentMethod";

ALTER TABLE "CatalogOrder" ADD CONSTRAINT "CatalogOrder_paymentMethod_check"
  CHECK ("paymentMethod" IS NULL OR "paymentMethod" IN ('CASH', 'TRANSFER', 'ACCOUNT'));
