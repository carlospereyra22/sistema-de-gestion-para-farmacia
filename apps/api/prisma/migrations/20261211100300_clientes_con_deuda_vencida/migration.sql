-- SISTEMA-137: seguir comprando a cuenta con deuda vencida. Los clientes que
-- ya existian quedan permitidos, como venian (no cambia nada para ellos); los
-- nuevos empiezan sin permitir.
ALTER TABLE "Customer" ADD COLUMN "allowCreditWithOverdueDebt" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Customer" ALTER COLUMN "allowCreditWithOverdueDebt" SET DEFAULT false;
